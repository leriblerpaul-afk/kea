// Tandem : envoi des rappels Web Push (version web / iPhone).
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

// ---------- envoi ----------

async function push(sub: SubRow, payload: Record<string, unknown>): Promise<'ok' | 'gone' | 'error'> {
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
      return json({ ok: true, publicKey });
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
