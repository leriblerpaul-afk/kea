import type { CalendarEvent } from '@/data/tables';
import { addDays, toKey, type DateKey } from '@/lib/dates';

/** Un morceau d'événement sur une rangée de jours consécutifs (une semaine). */
export interface Span {
  event: CalendarEvent;
  /** Première et dernière colonne occupées (incluses). */
  start: number;
  end: number;
  /** Ligne (0 = la plus haute). */
  lane: number;
  /** L'événement continue avant la première colonne / après la dernière. */
  before: boolean;
  after: boolean;
}

/**
 * Transforme les événements jour par jour en barres continues pour une rangée
 * de jours consécutifs. Un événement sur plusieurs jours devient une seule barre ;
 * les lignes sont attribuées pour qu'une barre garde la même hauteur d'un jour à l'autre.
 */
export function layoutSpans(
  days: Date[],
  byDay: Map<DateKey, CalendarEvent[]>,
  keep: (e: CalendarEvent) => boolean = () => true,
): { spans: Span[]; lanesByDay: number[][] } {
  const found = new Map<string, Span>();
  const order: Span[] = [];
  days.forEach((d, col) => {
    for (const e of byDay.get(toKey(d)) ?? []) {
      if (!keep(e)) continue;
      const s = found.get(e.id);
      if (s && s.end === col - 1) {
        s.end = col;
      } else if (!s) {
        const span: Span = { event: e, start: col, end: col, lane: 0, before: false, after: false };
        found.set(e.id, span);
        order.push(span);
      }
    }
  });
  if (days.length) {
    const prev = toKey(addDays(days[0], -1));
    const next = toKey(addDays(days[days.length - 1], 1));
    for (const s of order) {
      if (s.start === 0) s.before = (byDay.get(prev) ?? []).some((e) => e.id === s.event.id);
      if (s.end === days.length - 1) s.after = (byDay.get(next) ?? []).some((e) => e.id === s.event.id);
    }
  }
  // Les plus longues d'abord (elles restent en haut), puis dans l'ordre d'origine.
  const sorted = order
    .map((s, i) => ({ s, i }))
    .sort((a, b) => a.s.start - b.s.start || b.s.end - b.s.start - (a.s.end - a.s.start) || a.i - b.i)
    .map(({ s }) => s);
  const lanesByDay: number[][] = days.map(() => []);
  for (const s of sorted) {
    let lane = 0;
    while (lanesByDay.slice(s.start, s.end + 1).some((l) => l.includes(lane))) lane++;
    s.lane = lane;
    for (let col = s.start; col <= s.end; col++) lanesByDay[col].push(lane);
  }
  return { spans: sorted, lanesByDay };
}
