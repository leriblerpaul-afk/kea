import {
  addMonths,
  allDayRange,
  eventDayKeys,
  formatHour,
  formatLongDate,
  isoWeek,
  layoutDay,
  monthGrid,
  shiftRange,
  startOfWeek,
  toKey,
} from '../dates';

const d = (y: number, m: number, day: number, h = 0, min = 0) => new Date(y, m - 1, day, h, min);

describe('dates', () => {
  it('commence la semaine le lundi', () => {
    expect(toKey(startOfWeek(d(2026, 12, 6)))).toBe('2026-11-30'); // dimanche 6 → lundi 30
    expect(toKey(startOfWeek(d(2026, 12, 7)))).toBe('2026-12-07');
  });

  it('construit une grille de mois de 6 semaines', () => {
    const grid = monthGrid(d(2026, 12, 15));
    expect(grid).toHaveLength(42);
    expect(toKey(grid[0])).toBe('2026-11-30');
    expect(toKey(grid[41])).toBe('2027-01-10');
  });

  it('ajoute des mois sans déborder', () => {
    expect(toKey(addMonths(d(2026, 1, 31), 1))).toBe('2026-02-28');
  });

  it('calcule la semaine ISO', () => {
    expect(isoWeek(d(2026, 12, 31))).toBe(53);
    expect(isoWeek(d(2027, 1, 4))).toBe(1);
  });

  it('fait finir un créneau de nuit le lendemain', () => {
    const { start, end } = shiftRange(d(2026, 12, 10), '21:00:00', '07:00:00');
    expect(start).toEqual(d(2026, 12, 10, 21));
    expect(end).toEqual(d(2026, 12, 11, 7));
    const jour = shiftRange(d(2026, 12, 10), '09:00', '17:00');
    expect(jour.end).toEqual(d(2026, 12, 10, 17));
  });

  it('gère la plage des événements toute la journée', () => {
    const { start, end } = allDayRange(d(2026, 12, 24), d(2026, 12, 26));
    expect(eventDayKeys(start.toISOString(), end.toISOString())).toEqual(['2026-12-24', '2026-12-25', '2026-12-26']);
  });

  it('une nuit apparaît sur les deux jours, un événement qui finit à minuit sur un seul', () => {
    const nuit = shiftRange(d(2026, 12, 10), '21:00', '07:00');
    expect(eventDayKeys(nuit.start.toISOString(), nuit.end.toISOString())).toEqual(['2026-12-10', '2026-12-11']);
    expect(eventDayKeys(d(2026, 12, 10, 20).toISOString(), d(2026, 12, 11).toISOString())).toEqual(['2026-12-10']);
  });

  it('formate en français', () => {
    expect(formatHour('14:00:00')).toBe('14 h');
    expect(formatHour('07:30')).toBe('7 h 30');
    expect(formatLongDate(d(2026, 12, 1), d(2026, 6, 1))).toBe('mardi 1er décembre');
    expect(formatLongDate(d(2027, 1, 2), d(2026, 6, 1))).toBe('samedi 2 janvier 2027');
  });

  it('place côte à côte les événements qui se chevauchent', () => {
    const day = d(2026, 12, 10);
    const ev = (id: string, h1: number, h2: number) => ({
      id,
      start_at: d(2026, 12, 10, h1).toISOString(),
      end_at: d(2026, 12, 10, h2).toISOString(),
    });
    const out = layoutDay([ev('a', 9, 11), ev('b', 10, 12), ev('c', 13, 14)], day);
    const byId = Object.fromEntries(out.map((o) => [o.item.id, o]));
    expect(byId.a).toMatchObject({ top: 540, height: 120, column: 0, columns: 2 });
    expect(byId.b).toMatchObject({ column: 1, columns: 2 });
    expect(byId.c).toMatchObject({ column: 0, columns: 1 });
  });

  it('coupe une nuit au bord du jour affiché', () => {
    const nuit = shiftRange(d(2026, 12, 10), '21:00', '07:00');
    const item = { start_at: nuit.start.toISOString(), end_at: nuit.end.toISOString() };
    expect(layoutDay([item], d(2026, 12, 10))[0]).toMatchObject({ top: 21 * 60, height: 180 });
    expect(layoutDay([item], d(2026, 12, 11))[0]).toMatchObject({ top: 0, height: 420 });
  });
});
