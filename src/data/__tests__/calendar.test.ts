import { fromKey } from '@/lib/dates';

import { bulkApplyShift, bulkDeleteShifts, eventsBetween, reflowTemplateEvents, shiftEventsOnDays } from '../calendar';
import { LocalStore } from '../local';
import type { ShiftTemplate } from '../tables';
import { memoryDb } from './support/helpers';

let mockCounter = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `id-${++mockCounter}` }));

const ME = 'user-me';
const nuit = { id: 'tpl-nuit', name: 'Nuit', start_time: '21:00:00', end_time: '07:00:00', color: '#3B3F7A' } as ShiftTemplate;
const matin = { id: 'tpl-matin', name: 'Matin', start_time: '06:00:00', end_time: '14:00:00', color: '#E8A33D' } as ShiftTemplate;

async function store() {
  const s = new LocalStore(memoryDb(), 'couple-1', ME);
  await s.migrate();
  return s;
}

describe('saisie en masse', () => {
  it('crée tous les créneaux d’un coup, dans un même lot', async () => {
    const s = await store();
    const res = await bulkApplyShift(s, { template: nuit, days: ['2026-12-03', '2026-12-04', '2026-12-10'], ownerId: ME, categoryId: 'cat-travail' });
    expect(res).toEqual({ created: 3, updated: 0, deleted: 0 });
    const events = await eventsBetween(s, fromKey('2026-12-01'), fromKey('2026-12-31'));
    expect(events).toHaveLength(3);
    expect(new Set(events.map((e) => e.batch_id)).size).toBe(1);
    expect(events[0]).toMatchObject({ title: 'Nuit', visibility: 'personal', owner_id: ME, category_id: 'cat-travail', all_day: false });
    // la nuit du 3 finit le 4 à 7 h
    expect(new Date(events[0].end_at)).toEqual(new Date(2026, 11, 4, 7));
  });

  it('remplace un créneau existant le même jour au lieu de créer un doublon', async () => {
    const s = await store();
    await bulkApplyShift(s, { template: nuit, days: ['2026-12-03', '2026-12-04'], ownerId: ME, categoryId: null });
    const res = await bulkApplyShift(s, { template: matin, days: ['2026-12-04', '2026-12-05'], ownerId: ME, categoryId: null });
    expect(res).toEqual({ created: 1, updated: 1, deleted: 0 });
    const days = await shiftEventsOnDays(s, ME, ['2026-12-03', '2026-12-04', '2026-12-05']);
    expect(days.map((e) => e.title).sort()).toEqual(['Matin', 'Matin', 'Nuit']);
  });

  it('supprime en masse, éventuellement un seul type de créneau', async () => {
    const s = await store();
    await bulkApplyShift(s, { template: nuit, days: ['2026-12-03', '2026-12-04'], ownerId: ME, categoryId: null });
    await bulkApplyShift(s, { template: matin, days: ['2026-12-05'], ownerId: ME, categoryId: null });
    expect(await bulkDeleteShifts(s, { days: ['2026-12-03', '2026-12-04', '2026-12-05'], ownerId: ME, templateId: 'tpl-nuit' })).toMatchObject({ deleted: 2 });
    const left = await eventsBetween(s, fromKey('2026-12-01'), fromKey('2026-12-31'));
    expect(left.map((e) => e.title)).toEqual(['Matin']);
  });

  it("ne touche pas aux créneaux de l'autre personne", async () => {
    const s = await store();
    await bulkApplyShift(s, { template: nuit, days: ['2026-12-03'], ownerId: 'partenaire', categoryId: null });
    expect(await bulkDeleteShifts(s, { days: ['2026-12-03'], ownerId: ME })).toMatchObject({ deleted: 0 });
  });

  it('recale les horaires quand on modifie un créneau type', async () => {
    const s = await store();
    await bulkApplyShift(s, { template: nuit, days: ['2026-12-20'], ownerId: ME, categoryId: null });
    const n = await reflowTemplateEvents(s, { ...nuit, start_time: '22:00:00', end_time: '06:00:00' }, new Date(2026, 11, 1));
    expect(n).toBe(1);
    const [e] = await eventsBetween(s, fromKey('2026-12-20'), fromKey('2026-12-22'));
    expect(new Date(e.start_at)).toEqual(new Date(2026, 11, 20, 22));
    expect(new Date(e.end_at)).toEqual(new Date(2026, 11, 21, 6));
  });
});
