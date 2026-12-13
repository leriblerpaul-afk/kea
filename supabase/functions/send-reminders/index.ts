// Tandem : envoi des rappels par le serveur.
//   - version web / iPhone : Web Push (clés VAPID créées ici) ;
//   - APK Android : Firebase Cloud Messaging, si le secret FCM_SERVICE_ACCOUNT est défini
//     (Supabase › Edge Functions › Secrets ; voir docs/RAPPELS.md). Abonnement « fcm:<jeton> ».
// Lancée chaque minute par pg_cron (voir supabase/schema.sql, section 10).
//   POST {}                → envoie les rappels arrivés à échéance
//   POST { setup: true }   → crée les clés VAPID si besoin et programme la tâche pg_cron
//   POST { test: endpoint } → notification d'essai vers un abonnement enregistré
//   POST { dose, token, taken } → réponse « pris / pas pris » depuis une notification (navigateur)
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

type Payload = { title: string; body: string; url?: string; tag?: string; med?: { id: string; token: string; answer: string } };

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

async function pushFcm(sub: SubRow, payload: Payload): Promise<'ok' | 'gone' | 'error'> {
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

// ---------- médicaments : deux prises par jour selon le créneau de travail ----------

export type Shift = 'matin' | 'journee' | 'soir' | 'nuit' | 'repos';
/** Heures des deux prises (heure de Paris) selon le créneau qui commence ce jour-là. */
export const MED_TIMES: Record<Shift, [string, string]> = {
  matin: ['05:30', '20:00'],
  journee: ['07:00', '21:00'],
  soir: ['08:00', '21:30'],
  nuit: ['07:00', '20:00'],
  repos: ['07:00', '21:00'],
};
export const MED_REPEAT_MIN = 15; // relance tant qu'il n'y a pas de réponse…
export const MED_REPEAT_FOR_MIN = 120; // … pendant 2 h au plus (pas de relances toute la nuit)

/** « Matin », « Journée », « Soir », « Nuit » (noms des créneaux types) → type de journée. */
export function shiftKind(name: string | null | undefined): Shift | null {
  const n = (name ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
  if (n.startsWith('mat')) return 'matin';
  if (n.startsWith('jour')) return 'journee';
  if (n.startsWith('soir')) return 'soir';
  if (n.startsWith('nuit')) return 'nuit';
  return null;
}

/** Jour à Paris (AAAA-MM-JJ) d'un instant. */
export function parisDay(at: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
}

export function addDay(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Instant correspondant à « jour + HH:MM » heure de Paris (gère l'heure d'été). */
export function parisAt(day: string, hhmm: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  const wall = Date.UTC(y, m - 1, d, h, mi);
  let at = new Date(wall - parisOffset(new Date(wall)) * 60000);
  at = new Date(wall - parisOffset(at) * 60000);
  return at;
}

type ShiftRow = { start_at: string; name: string | null };

function firstShift(day: string, shifts: ShiftRow[]): Shift | null {
  const found = shifts.filter((s) => shiftKind(s.name) && parisDay(new Date(s.start_at)) === day).sort((a, b) => a.start_at.localeCompare(b.start_at));
  return found.length ? shiftKind(found[0].name) : null;
}

/**
 * Créneau du jour : le premier créneau reconnu qui commence ce jour-là, d'abord parmi ceux
 * de la personne, sinon parmi ceux du couple (un seul des deux a souvent des créneaux) ; sinon « repos ».
 */
export function dayShift(day: string, own: ShiftRow[], couple: ShiftRow[] = []): Shift {
  return firstShift(day, own) ?? firstShift(day, couple) ?? 'repos';
}

export interface PlannedDose {
  day: string;
  slot: 1 | 2;
  shift: Shift;
  dueAt: Date;
}

/** Prises d'hier et d'aujourd'hui, dans l'ordre. */
export function medPlan(now: Date, own: ShiftRow[], couple: ShiftRow[] = []): PlannedDose[] {
  const today = parisDay(now);
  const out: PlannedDose[] = [];
  for (const day of [addDay(today, -1), today]) {
    const shift = dayShift(day, own, couple);
    MED_TIMES[shift].forEach((t, i) => out.push({ day, slot: (i + 1) as 1 | 2, shift, dueAt: parisAt(day, t) }));
  }
  return out.sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime());
}

const hhmm = (at: Date) => new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(at);

export function medBody(dose: { slot: number; due_at: string }, previous: { status: string; due_at: string } | null, repeat: boolean): string {
  const which = dose.slot === 1 ? 'du matin' : 'du soir';
  let text = `${repeat ? 'Toujours en attente · ' : ''}Prise ${which} (${hhmm(new Date(dose.due_at))}). Touche pour répondre « pris » ou « pas pris ».`;
  if (previous && (previous.status === 'missed' || previous.status === 'pending')) {
    text += `\n⚠️ La prise de ${hhmm(new Date(previous.due_at))} n'a pas été validée.`;
  }
  return text;
}

export function medFollowBody(dose: { slot: number; due_at: string }): string {
  return `Prise ${dose.slot === 1 ? 'du matin' : 'du soir'} (${hhmm(new Date(dose.due_at))}). Tu verras dans Tandem si elle est prise.`;
}

/** Doit-on (re)notifier cette prise maintenant ? */
export function medShouldSend(dose: { status: string; due_at: string; last_sent_at: string | null }, now: Date): boolean {
  if (dose.status !== 'pending') return false;
  const due = new Date(dose.due_at).getTime();
  if (now.getTime() < due || now.getTime() - due > MED_REPEAT_FOR_MIN * 60000) return false;
  return !dose.last_sent_at || now.getTime() - new Date(dose.last_sent_at).getTime() >= MED_REPEAT_MIN * 60000 - 30_000;
}

interface DoseRow {
  id: string;
  user_id: string;
  day: string;
  slot: number;
  due_at: string;
  status: string;
  sent_count: number;
  last_sent_at: string | null;
  token: string;
}

async function sendMeds(now = new Date()): Promise<number> {
  // « * » : la colonne follow peut manquer tant que le script SQL n'a pas été relancé.
  const { data: allSettings, error } = await db.from('med_settings').select('*');
  if (error) {
    // Section 11 du script SQL pas encore lancée : les rappels d'événements continuent.
    if (/med_settings/.test(error.message)) return 0;
    throw new Error(`med_settings : ${error.message}`);
  }
  const settings = (allSettings ?? []).filter((s) => s.enabled === true);
  if (!settings.length) return 0;
  const users = settings.map((s) => s.user_id as string);
  const coupleOf = new Map(settings.map((s) => [s.user_id as string, s.couple_id as string]));
  // En soutien : prévenus des prises de l'autre, sans pouvoir y répondre.
  const followers = (allSettings ?? []).filter((s) => s.follow === true);
  const today = parisDay(now);

  const { data: shiftEvents } = await db
    .from('events')
    .select('couple_id, owner_id, start_at, shift_template_id, title')
    .in('couple_id', [...new Set(coupleOf.values())])
    .not('shift_template_id', 'is', null)
    .is('deleted_at', null)
    .gte('start_at', parisAt(addDay(today, -1), '00:00').toISOString())
    .lt('start_at', parisAt(addDay(today, 1), '00:00').toISOString());
  const templateIds = [...new Set((shiftEvents ?? []).map((e) => e.shift_template_id as string))];
  const { data: templates } = templateIds.length ? await db.from('shift_templates').select('id, name').in('id', templateIds) : { data: [] };
  const nameOf = new Map((templates ?? []).map((t) => [t.id as string, t.name as string]));
  const couples = [...new Set(coupleOf.values())];
  const { data: subs } = await db.from('push_subscriptions').select('endpoint, user_id, couple_id, p256dh, auth').in('couple_id', couples);
  const { data: profiles } = followers.length ? await db.from('profiles').select('id, display_name').in('id', users) : { data: [] };
  const nameOf2 = new Map((profiles ?? []).map((p) => [p.id as string, (p.display_name as string | null) || 'ta moitié']));

  let sent = 0;
  for (const user of users) {
    const row = (e: Record<string, unknown>): ShiftRow => ({
      start_at: e.start_at as string,
      name: nameOf.get(e.shift_template_id as string) ?? (e.title as string | null),
    });
    const ofCouple = (shiftEvents ?? []).filter((e) => e.couple_id === coupleOf.get(user));
    const due = medPlan(
      now,
      ofCouple.filter((e) => e.owner_id === user).map(row),
      ofCouple.map(row),
    ).filter((d) => d.dueAt <= now);
    const latest = due.at(-1);
    if (!latest) continue;

    // Crée la prise en cours (une seule : pas de rattrapage en rafale), les précédentes sans réponse passent « manquées ».
    await db
      .from('med_doses')
      .upsert({ user_id: user, day: latest.day, slot: latest.slot, shift: latest.shift, due_at: latest.dueAt.toISOString() }, { onConflict: 'user_id,day,slot', ignoreDuplicates: true });
    await db.from('med_doses').update({ status: 'missed' }).eq('user_id', user).eq('status', 'pending').lt('due_at', latest.dueAt.toISOString());

    const { data: rows } = await db
      .from('med_doses')
      .select('id, user_id, day, slot, due_at, status, sent_count, last_sent_at, token')
      .eq('user_id', user)
      .lte('due_at', latest.dueAt.toISOString())
      .order('due_at', { ascending: false })
      .limit(2);
    const [dose, previous] = (rows ?? []) as DoseRow[];
    if (!dose || !medShouldSend(dose, now)) continue;

    // Réserve l'envoi (un seul passage du cron gagne).
    const { data: claimed } = await db
      .from('med_doses')
      .update({ last_sent_at: now.toISOString(), sent_count: dose.sent_count + 1 })
      .eq('id', dose.id)
      .eq('sent_count', dose.sent_count)
      .eq('status', 'pending')
      .select('id');
    if (!claimed?.length) continue;

    const payload: Payload = {
      title: '💊 Médicaments',
      body: medBody(dose, previous ?? null, dose.sent_count > 0),
      url: `/medicament?id=${dose.id}`,
      tag: `med:${dose.id}`,
      med: { id: dose.id, token: dose.token, answer: `${SUPABASE_URL}/functions/v1/send-reminders` },
    };
    for (const s of ((subs ?? []) as SubRow[]).filter((s) => s.user_id === user)) {
      if ((await push(s, payload)) === 'ok') sent++;
    }
    // Soutien : une seule notification, à l'heure de la prise (pas les relances).
    if (dose.sent_count === 0) {
      const fans = followers.filter((f) => f.user_id !== user && f.couple_id === coupleOf.get(user)).map((f) => f.user_id as string);
      const info: Payload = {
        title: `💊 Médicaments de ${nameOf2.get(user) ?? 'ta moitié'}`,
        body: medFollowBody(dose),
        url: '/medicament',
        tag: `medf:${dose.id}`,
      };
      for (const s of ((subs ?? []) as SubRow[]).filter((s) => fans.includes(s.user_id))) {
        if ((await push(s, info)) === 'ok') sent++;
      }
    }
  }
  return sent;
}

/** Réponse depuis les boutons d'une notification (navigateur) : le jeton de la prise sert de preuve. */
async function answerFromNotification(input: { dose?: unknown; token?: unknown; taken?: unknown }): Promise<boolean> {
  const uuid = /^[0-9a-f-]{36}$/i;
  if (typeof input.dose !== 'string' || typeof input.token !== 'string' || !uuid.test(input.dose) || !uuid.test(input.token)) return false;
  const { data } = await db
    .from('med_doses')
    .update({ status: input.taken === true ? 'taken' : 'skipped', answered_at: new Date().toISOString() })
    .eq('id', input.dose)
    .eq('token', input.token)
    .select('id');
  return !!data?.length;
}

// ---------- envoi ----------

async function push(sub: SubRow, payload: Payload): Promise<'ok' | 'gone' | 'error'> {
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
    if (typeof input.dose === 'string') {
      const ok = await answerFromNotification(input);
      return json({ ok }, ok ? 200 : 404);
    }
    const now = new Date();
    const events = await sendDue(now);
    let meds = 0;
    try {
      meds = await sendMeds(now);
    } catch (e) {
      console.error('médicaments', e);
    }
    return json({ ok: true, ...events, meds });
  } catch (e) {
    console.error(e);
    return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 500);
  }
}

Deno.serve(handle);
