/**
 * Rappels d'événements : liste de minutes avant le début, stockée en texte « 60,1440 ».
 * Pour un événement « toute la journée », le rappel se cale sur 9 h le jour même
 * (« 1 jour avant » = la veille à 9 h), comme Google Agenda.
 * Même logique côté serveur (supabase/functions/send-reminders) : garder les deux en phase.
 */

export const MAX_REMINDER_MINUTES = 30 * 24 * 60; // 30 jours
export const ALL_DAY_HOUR = 9;

export const REMINDER_PRESETS: number[] = [0, 15, 60, 180, 1440, 2 * 1440, 5 * 1440, 7 * 1440];

export function parseReminders(text: string | null | undefined): number[] {
  if (!text) return [];
  const set = new Set<number>();
  for (const part of text.split(',')) {
    const n = Number(part.trim());
    if (Number.isInteger(n) && n >= 0 && n <= MAX_REMINDER_MINUTES) set.add(n);
  }
  return [...set].sort((a, b) => a - b);
}

export function serializeReminders(list: number[]): string | null {
  const clean = parseReminders(list.join(','));
  return clean.length ? clean.join(',') : null;
}

/** « 1 h avant », « 2 jours avant », « À l'heure de début »… */
export function reminderLabel(minutes: number, allDay = false): string {
  if (minutes === 0) return allDay ? 'Le jour même à 9 h' : "À l'heure";
  if (minutes % 1440 === 0) {
    const d = minutes / 1440;
    if (d % 7 === 0) return `${d / 7} semaine${d / 7 > 1 ? 's' : ''} avant`;
    return `${d} jour${d > 1 ? 's' : ''} avant`;
  }
  if (minutes % 60 === 0) return `${minutes / 60} h avant`;
  if (minutes > 60) return `${Math.floor(minutes / 60)} h ${minutes % 60} avant`;
  return `${minutes} min avant`;
}

/** Instant de référence : le début, ou 9 h le premier jour d'un événement toute la journée. */
export function reminderBase(startAt: string, allDay: boolean): Date {
  const d = new Date(startAt);
  if (allDay) d.setHours(ALL_DAY_HOUR, 0, 0, 0);
  return d;
}

export function dueAt(startAt: string, allDay: boolean, minutes: number): Date {
  return new Date(reminderBase(startAt, allDay).getTime() - minutes * 60_000);
}

export interface ReminderEvent {
  id: string;
  title: string;
  start_at: string;
  all_day: boolean;
  reminders: string | null;
  visibility: string;
  owner_id: string | null;
  deleted_at?: string | null;
}

export interface DueReminder {
  key: string; // « eventId:minutes »
  eventId: string;
  minutes: number;
  at: Date;
  title: string;
  body: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Texte de la notification (« Dans 1 h · 14:30 », « Demain · toute la journée »). */
export function reminderBody(startAt: string, allDay: boolean, minutes: number): string {
  const start = new Date(startAt);
  const when = allDay ? 'toute la journée' : `${pad(start.getHours())}:${pad(start.getMinutes())}`;
  if (minutes === 0) return allDay ? "Aujourd'hui · toute la journée" : `Maintenant · ${when}`;
  if (minutes < 1440 && !allDay) return `Dans ${reminderLabel(minutes).replace(' avant', '')} · ${when}`;
  const days = Math.round(minutes / 1440);
  if (days === 1) return `Demain · ${when}`;
  return `Dans ${days} jours · ${when}`;
}

/**
 * Rappels à programmer sur ce téléphone : événements communs + mes événements perso,
 * entre maintenant et `horizonDays`, au plus `limit` (Android limite le nombre d'alarmes).
 */
export function upcomingReminders(
  events: ReminderEvent[],
  opts: { meId: string | null; now?: Date; horizonDays?: number; limit?: number },
): DueReminder[] {
  const now = opts.now ?? new Date();
  const horizon = now.getTime() + (opts.horizonDays ?? 35) * 86_400_000;
  const out: DueReminder[] = [];
  for (const e of events) {
    if (e.deleted_at) continue;
    if (e.visibility === 'personal' && e.owner_id !== opts.meId) continue;
    for (const m of parseReminders(e.reminders)) {
      const at = dueAt(e.start_at, e.all_day, m);
      if (at.getTime() <= now.getTime() || at.getTime() > horizon) continue;
      out.push({ key: `${e.id}:${m}`, eventId: e.id, minutes: m, at, title: e.title, body: reminderBody(e.start_at, e.all_day, m) });
    }
  }
  out.sort((a, b) => a.at.getTime() - b.at.getTime());
  return out.slice(0, opts.limit ?? 150);
}
