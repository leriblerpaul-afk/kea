// Tandem : envoi des rappels par le serveur.
//   - version web / iPhone : Web Push (clés VAPID créées ici) ;
//   - APK Android : Firebase Cloud Messaging, si le secret FCM_SERVICE_ACCOUNT est défini
//     (Supabase › Edge Functions › Secrets ; voir docs/RAPPELS.md). Abonnement « fcm:<jeton> ».
// Lancée chaque minute par pg_cron (voir supabase/schema.sql, section 10).
//   POST {}                → envoie les rappels arrivés à échéance
//   POST { setup: true }   → crée les clés VAPID si besoin et programme la tâche pg_cron
//   POST { test: endpoint } → notification d'essai vers un abonnement enregistré
// Fichier unique, à coller dans Supabase › Edge Functions (voir docs/RAPPELS.md).
// Aucune clé secrète ici : SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis par Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2';
import * as webpush from 'jsr:@negrel/webpush@0.5.0';


const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const db = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
// Contact exigé par Apple dans chaque Web Push : l'adresse de la version web.
const SUBJECT = Deno.env.get('VAPID_SUBJECT') ?? 'https://kea-app-2uc.pages.dev';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface SubRow {
  endpoint: string;
  user_id: string;
  couple_id: string;
  p256dh: string;
  auth: string;
}

// ---------- calcul des rappels (même logique que src/lib/reminders.ts : garder en phase) ----------
export const TZ = 'Europe/Paris';
export const WINDOW_MIN = 30; // rattrape un rappel manqué jusqu'à 30 min (cron en retard, panne)
const ALL_DAY_HOUR = 9;

export interface EventRow {
  id: string;
  couple_id: string;
  title: string;
  start_at: string;
  all_day: boolean;
  reminders: string;
  visibility: string;
  owner_id: string | null;
}

export function parseReminders(text: string | null): number[] {
  if (!text) return [];
  return [...new Set(text.split(',').map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 43200))];
}

/** Décalage (minutes) de Paris à un instant donné : gère l'heure d'été. */
export function parisOffset(at: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(at)
    .reduce<Record<string, string>>((acc, p) => ((acc[p.type] = p.value), acc), {});
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
  return Math.round((asUtc - at.getTime()) / 60000);
}

export function reminderBase(e: EventRow): Date {
  const start = new Date(e.start_at);
  if (!e.all_day) return start;
  // minuit local du premier jour → 9 h locale le même jour
  const nine = new Date(start.getTime() + ALL_DAY_HOUR * 3600_000);
  return new Date(nine.getTime() - (parisOffset(nine) - parisOffset(start)) * 60000);
}

function label(minutes: number): string {
  if (minutes % 1440 === 0) return `${minutes / 1440} j`;
  if (minutes % 60 === 0) return `${minutes / 60} h`;
  if (minutes > 60) return `${Math.floor(minutes / 60)} h ${minutes % 60}`;
  return `${minutes} min`;
}

export function body(e: EventRow, minutes: number): string {
  const when = e.all_day
    ? 'toute la journée'
    : new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(e.start_at));
  if (minutes === 0) return e.all_day ? "Aujourd'hui · toute la journée" : `Maintenant · ${when}`;
  if (minutes < 1440 && !e.all_day) return `Dans ${label(minutes)} · ${when}`;
  const days = Math.round(minutes / 1440);
  return days === 1 ? `Demain · ${when}` : `Dans ${days} jours · ${when}`;
}

/** Rappels arrivés à échéance entre `now - WINDOW_MIN` et `now`. */
export function dueReminders(events: EventRow[], now: Date): { e: EventRow; minutes: number; dueAt: Date }[] {
  const due: { e: EventRow; minutes: number; dueAt: Date }[] = [];
  for (const e of events) {
    for (const m of parseReminders(e.reminders)) {
      const dueAt = new Date(reminderBase(e).getTime() - m * 60000);
      if (dueAt <= now && dueAt.getTime() > now.getTime() - WINDOW_MIN * 60000) due.push({ e, minutes: m, dueAt });
    }
  }
  return due;
}

// ---------- clés VAPID (créées une seule fois, gardées dans private.push_keys) ----------

let server: webpush.ApplicationServer | null = null;

async function appServer(): Promise<webpush.ApplicationServer> {
  if (server) return server;
  const { data: stored, error } = await db.rpc('vapid_keys');
  if (error) throw new Error(`vapid_keys : ${error.message}`);
  let exported: webpush.ExportedVapidKeys;
  if (stored) {
    exported = JSON.parse(stored as string);
  } else {
    const pair = await webpush.generateVapidKeys({ extractable: true });
    const pub = await webpush.exportApplicationServerKey(pair);
    const priv = JSON.stringify(await webpush.exportVapidKeys(pair));
    const { data: kept, error: e2 } = await db.rpc('store_vapid_keys', { pub, priv });
    if (e2) throw new Error(`store_vapid_keys : ${e2.message}`);
    exported = JSON.parse(kept as string);
  }
  const vapidKeys = await webpush.importVapidKeys(exported);
  server = await webpush.ApplicationServer.new({ contactInformation: SUBJECT, vapidKeys });
  return server;
}

// ---------- Firebase Cloud Messaging (APK Android) ----------

export interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

export function serviceAccount(raw = Deno.env.get('FCM_SERVICE_ACCOUNT')): ServiceAccount | null {
  if (!raw) return null;
  try {
    const sa = JSON.parse(raw);
    return sa.project_id && sa.client_email && sa.private_key ? sa : null;
  } catch {
    return null;
  }
}

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const text = (s: string) => new TextEncoder().encode(s);

let googleToken: { value: string; exp: number; key: string } | null = null;

/** Jeton OAuth de Google à partir du compte de service (JWT signé RS256), gardé ~1 h. */
export async function fcmAccessToken(sa: ServiceAccount, now = Date.now()): Promise<string> {
  const cacheKey = `${sa.client_email}|${sa.private_key.slice(-40)}`;
  if (googleToken && googleToken.key === cacheKey && googleToken.exp > now + 60_000) return googleToken.value;
  const iat = Math.floor(now / 1000);
  const head = b64url(text(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claims = b64url(
    text(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600 })),
  );
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s/g, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, text(`${head}.${claims}`)));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claims}.${b64url(sig)}` }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) throw new Error(`jeton Google refusé (${res.status}) : ${JSON.stringify(data).slice(0, 200)}`);
  googleToken = { value: data.access_token, exp: now + (data.expires_in ?? 3600) * 1000, key: cacheKey };
  return googleToken.value;
}

export function fcmMessage(token: string, payload: { title: string; body: string; url?: string; tag?: string }) {
  const data: Record<string, string> = {};
  if (payload.url) data.url = payload.url;
  return {
    message: {
      token,
      notification: { title: payload.title, body: payload.body },
      data,
      android: {
        priority: 'HIGH',
        ttl: '21600s',
        notification: { channel_id: 'rappels', color: '#566628', ...(payload.tag ? { tag: payload.tag } : {}) },
      },
    },
  };
}

async function pushFcm(sub: SubRow, payload: { title: string; body: string; url?: string; tag?: string }): Promise<'ok' | 'gone' | 'error'> {
  const sa = serviceAccount();
  if (!sa) {
    console.error('FCM_SERVICE_ACCOUNT absent : rappel Android non envoyé');
    return 'error';
  }
  try {
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await fcmAccessToken(sa)}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(fcmMessage(sub.endpoint.slice(4), payload)),
    });
    if (res.ok) return 'ok';
    const detail = await res.text().catch(() => '');
    console.error('FCM refusé', res.status, detail.slice(0, 300));
    // Droits ou clé modifiés : on redemande un jeton au prochain essai.
    if (res.status === 401 || res.status === 403) googleToken = null;
    if (res.status === 404 || detail.includes('UNREGISTERED')) {
      await db.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
      return 'gone';
    }
  } catch (e) {
    console.error('FCM', e);
  }
  return 'error';
}

// ---------- envoi ----------

async function push(sub: SubRow, payload: { title: string; body: string; url?: string; tag?: string }): Promise<'ok' | 'gone' | 'error'> {
  if (sub.endpoint.startsWith('fcm:')) return pushFcm(sub, payload);
  try {
    const as = await appServer();
    await as.subscribe({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }).pushTextMessage(JSON.stringify(payload), {
      urgency: webpush.Urgency.High,
      ttl: 6 * 3600,
    });
    return 'ok';
  } catch (e) {
    if (e instanceof webpush.PushMessageError) {
      const status = e.response.status;
      console.error('push refusé', status, await e.response.text().catch(() => ''));
      if (status === 404 || status === 410) {
        await db.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
        return 'gone';
      }
    } else console.error('push', e);
    return 'error';
  }
}

async function sendDue(now = new Date()) {
  const from = new Date(now.getTime() - 86400_000).toISOString();
  const to = new Date(now.getTime() + 31 * 86400_000).toISOString();
  const { data: events, error } = await db
    .from('events')
    .select('id, couple_id, title, start_at, all_day, reminders, visibility, owner_id')
    .not('reminders', 'is', null)
    .is('deleted_at', null)
    .gte('start_at', from)
    .lte('start_at', to);
  if (error) throw new Error(error.message);

  const due = dueReminders((events ?? []) as EventRow[], now);
  if (due.length === 0) return { sent: 0 };

  // Réserve chaque rappel dans le journal : s'il y est déjà, un autre passage l'a envoyé.
  const { data: claimed, error: logError } = await db
    .from('reminder_log')
    .upsert(
      due.map((d) => ({ event_id: d.e.id, minutes: d.minutes, due_at: d.dueAt.toISOString() })),
      { onConflict: 'event_id,minutes,due_at', ignoreDuplicates: true },
    )
    .select('event_id, minutes, due_at');
  if (logError) throw new Error(logError.message);
  const mine = new Set((claimed ?? []).map((r) => `${r.event_id}|${r.minutes}|${new Date(r.due_at).getTime()}`));
  const todo = due.filter((d) => mine.has(`${d.e.id}|${d.minutes}|${d.dueAt.getTime()}`));
  if (todo.length === 0) return { sent: 0 };

  const couples = [...new Set(todo.map((d) => d.e.couple_id))];
  const { data: subs } = await db.from('push_subscriptions').select('endpoint, user_id, couple_id, p256dh, auth').in('couple_id', couples);
  let sent = 0;
  for (const d of todo) {
    const targets = ((subs ?? []) as SubRow[]).filter(
      (s) => s.couple_id === d.e.couple_id && (d.e.visibility !== 'personal' || s.user_id === d.e.owner_id),
    );
    for (const s of targets) {
      const r = await push(s, { title: d.e.title, body: body(d.e, d.minutes), url: `/evenement?id=${d.e.id}`, tag: `${d.e.id}:${d.minutes}` });
      if (r === 'ok') sent++;
    }
  }
  return { sent };
}

export async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
  try {
    const input = await req.json().catch(() => ({}));
    if (input.setup) {
      const as = await appServer();
      const publicKey = await webpush.exportApplicationServerKey(as.vapidKeys);
      const { error } = await db.rpc('schedule_reminders', { fn_url: `${SUPABASE_URL}/functions/v1/send-reminders` });
      if (error) return json({ ok: false, error: `schedule_reminders : ${error.message}` }, 500);
      return json({ ok: true, publicKey, fcm: serviceAccount() !== null });
    }
    if (typeof input.test === 'string') {
      const { data: sub } = await db.from('push_subscriptions').select('endpoint, user_id, couple_id, p256dh, auth').eq('endpoint', input.test).maybeSingle();
      if (!sub) return json({ ok: false, error: 'abonnement inconnu' }, 404);
      const r = await push(sub as SubRow, { title: 'Tandem', body: 'Les rappels fonctionnent sur ce téléphone 🎉', url: '/reglages' });
      return json({ ok: r === 'ok', result: r }, r === 'ok' ? 200 : 502);
    }
    return json({ ok: true, ...(await sendDue()) });
  } catch (e) {
    console.error(e);
    return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 500);
  }
}

Deno.serve(handle);
