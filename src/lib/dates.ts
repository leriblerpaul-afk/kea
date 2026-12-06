/**
 * Outils de dates en heure locale du téléphone (Europe/Paris pour Tandem).
 * Noms français écrits en dur : pas de dépendance à Intl, dont la prise en charge varie selon les moteurs JS.
 */

export const MONTHS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];
export const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
/** Lundi en premier */
export const WEEKDAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
export const WEEKDAYS_SHORT = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];
export const WEEKDAYS_LETTER = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

export type DateKey = string; // 'YYYY-MM-DD'

const pad = (n: number) => String(n).padStart(2, '0');

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes(), d.getSeconds());
}

export function addMonths(d: Date, n: number): Date {
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return new Date(target.getFullYear(), target.getMonth(), Math.min(d.getDate(), lastDay));
}

export function addYears(d: Date, n: number): Date {
  return addMonths(d, 12 * n);
}

/** 0 = lundi … 6 = dimanche */
export function weekdayIndex(d: Date): number {
  return (d.getDay() + 6) % 7;
}

export function startOfWeek(d: Date): Date {
  return addDays(startOfDay(d), -weekdayIndex(d));
}

export function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export function daysInMonth(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

export function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function toKey(d: Date): DateKey {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromKey(key: DateKey): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Grille d'un mois : 6 semaines de 7 jours, commençant le lundi. */
export function monthGrid(d: Date): Date[] {
  const first = startOfWeek(startOfMonth(d));
  return Array.from({ length: 42 }, (_, i) => addDays(first, i));
}

/** Numéro de semaine ISO 8601. */
export function isoWeek(d: Date): number {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export function formatTime(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** « 14:00 » → « 14 h », « 14:30 » → « 14 h 30 » */
export function formatHour(hhmm: string): string {
  const [h, m] = hhmm.split(':');
  return m && m !== '00' ? `${Number(h)} h ${m}` : `${Number(h)} h`;
}

/** « samedi 12 décembre » (+ année si différente de l'année en cours) */
export function formatLongDate(d: Date, now = new Date()): string {
  const base = `${WEEKDAYS[weekdayIndex(d)]} ${d.getDate() === 1 ? '1er' : d.getDate()} ${MONTHS[d.getMonth()]}`;
  return d.getFullYear() === now.getFullYear() ? base : `${base} ${d.getFullYear()}`;
}

export function formatShortDate(d: Date): string {
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}

export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Combine une date et une heure « HH:MM(:SS) » en Date locale. */
export function atTime(day: Date, hhmm: string): Date {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h || 0, m || 0);
}

/**
 * Plage d'un créneau type pour un jour donné.
 * Si l'heure de fin est avant (ou égale à) l'heure de début, le créneau finit le lendemain (ex. Nuit 21 h → 7 h).
 */
export function shiftRange(day: Date, startTime: string, endTime: string): { start: Date; end: Date } {
  const start = atTime(day, startTime);
  let end = atTime(day, endTime);
  if (end.getTime() <= start.getTime()) end = addDays(end, 1);
  return { start, end };
}

/** Plage d'un événement « toute la journée » : minuit du 1er jour → minuit du lendemain du dernier jour. */
export function allDayRange(firstDay: Date, lastDay: Date = firstDay): { start: Date; end: Date } {
  return { start: startOfDay(firstDay), end: addDays(startOfDay(lastDay), 1) };
}

/** Jours (clés) couverts par un événement. Un événement qui finit pile à minuit ne déborde pas sur le lendemain. */
export function eventDayKeys(startIso: string, endIso: string): DateKey[] {
  const start = new Date(startIso);
  const end = new Date(endIso);
  const keys: DateKey[] = [];
  let cursor = startOfDay(start);
  const lastInstant = end.getTime() > start.getTime() ? new Date(end.getTime() - 1) : start;
  const last = startOfDay(lastInstant);
  while (cursor.getTime() <= last.getTime() && keys.length < 366) {
    keys.push(toKey(cursor));
    cursor = addDays(cursor, 1);
  }
  return keys;
}

/** Vrai si [start, end[ touche l'intervalle [from, to[. */
export function overlaps(startIso: string, endIso: string, from: Date, to: Date): boolean {
  const s = new Date(startIso).getTime();
  const e = Math.max(new Date(endIso).getTime(), s + 1);
  return s < to.getTime() && e > from.getTime();
}

export interface TimedLayout<T> {
  item: T;
  /** minutes depuis minuit le jour affiché */
  top: number;
  height: number;
  column: number;
  columns: number;
}

/**
 * Place les événements avec heure dans une colonne de jour :
 * ceux qui se chevauchent sont mis côte à côte.
 */
export function layoutDay<T extends { start_at: string; end_at: string }>(items: T[], day: Date): TimedLayout<T>[] {
  const dayStart = startOfDay(day).getTime();
  const dayEnd = addDays(startOfDay(day), 1).getTime();
  const placed = items
    .map((item) => {
      const s = Math.max(new Date(item.start_at).getTime(), dayStart);
      const e = Math.min(Math.max(new Date(item.end_at).getTime(), s + 15 * 60000), dayEnd);
      return { item, s, e };
    })
    .filter((p) => p.e > dayStart && p.s < dayEnd)
    .sort((a, b) => a.s - b.s || b.e - a.e);

  const result: TimedLayout<T>[] = [];
  let group: { item: T; s: number; e: number; col: number }[] = [];
  let groupEnd = -Infinity;
  const flush = () => {
    const cols = Math.max(1, ...group.map((g) => g.col + 1));
    for (const g of group) {
      result.push({
        item: g.item,
        top: (g.s - dayStart) / 60000,
        height: Math.max(20, (g.e - g.s) / 60000),
        column: g.col,
        columns: cols,
      });
    }
    group = [];
  };
  for (const p of placed) {
    if (p.s >= groupEnd && group.length) flush();
    const used = new Set(group.filter((g) => g.e > p.s).map((g) => g.col));
    let col = 0;
    while (used.has(col)) col++;
    group.push({ ...p, col });
    groupEnd = group.length === 1 ? p.e : Math.max(groupEnd, p.e);
  }
  if (group.length) flush();
  return result;
}
