import type { CalendarEvent } from '@/data/tables';
import { addDays, toKey, type DateKey } from '@/lib/dates';

import { layoutSpans } from '../spans';

const monday = new Date(2026, 11, 7);
const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
const ev = (id: string) => ({ id, title: id }) as unknown as CalendarEvent;

function byDayOf(entries: [CalendarEvent, number, number][]) {
  const m = new Map<DateKey, CalendarEvent[]>();
  for (const [e, from, to] of entries)
    for (let i = from; i <= to; i++) {
      const k = toKey(addDays(monday, i));
      m.set(k, [...(m.get(k) ?? []), e]);
    }
  return m;
}

describe('layoutSpans', () => {
  it('fait une seule barre pour un événement sur plusieurs jours', () => {
    const { spans } = layoutSpans(week, byDayOf([[ev('vacances'), 1, 3]]));
    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({ start: 1, end: 3, lane: 0, before: false, after: false });
  });

  it('signale la continuité avec la semaine précédente et suivante', () => {
    const { spans } = layoutSpans(week, byDayOf([[ev('long'), -2, 9]]));
    expect(spans[0]).toMatchObject({ start: 0, end: 6, before: true, after: true });
  });

  it('garde la même ligne d’un jour à l’autre et empile sans chevauchement', () => {
    const { spans, lanesByDay } = layoutSpans(
      week,
      byDayOf([
        [ev('a'), 0, 0],
        [ev('long'), 0, 4],
        [ev('b'), 2, 2],
        [ev('c'), 1, 2],
      ]),
    );
    const lane = (id: string) => spans.find((s) => s.event.id === id)!.lane;
    expect(lane('long')).toBe(0);
    expect(lane('a')).toBe(1);
    expect(lane('c')).toBe(1);
    expect(lane('b')).toBe(2);
    expect(lanesByDay[2].sort()).toEqual([0, 1, 2]);
  });

  it('applique le filtre', () => {
    const { spans } = layoutSpans(week, byDayOf([[ev('x'), 0, 1]]), (e) => e.id !== 'x');
    expect(spans).toHaveLength(0);
  });
});
