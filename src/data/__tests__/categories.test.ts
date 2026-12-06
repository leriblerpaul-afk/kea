import { alignCategories, mergeCategories, removeSharedCategory, saveSharedCategory, sharedCategories } from '../categories';
import { LocalStore } from '../local';
import type { EventCategory, WishCategory } from '../tables';
import { memoryDb } from './support/helpers';

let mockCounter = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `id-${++mockCounter}` }));

/** Données d'un couple créé avec l'ancienne version (catégories du calendrier d'origine). */
async function legacy() {
  const s = new LocalStore(memoryDb(), 'couple-1', 'me');
  await s.migrate();
  await s.save('event_categories', [
    { id: 'ev-travail', name: 'Travail', color: '#4A6FA5', sort_order: 0, is_default: true },
    { id: 'ev-ext', name: 'Activités extérieures', color: '#4F8A3C', sort_order: 1, is_default: true },
    { id: 'ev-int', name: 'Activités intérieures', color: '#C9822B', sort_order: 2, is_default: true },
    { id: 'ev-rdv', name: 'RDV perso', color: '#9C5BA5', sort_order: 3, is_default: true },
    { id: 'ev-vac', name: 'Vacances', color: '#E2B33C', sort_order: 4, is_default: true },
    { id: 'ev-div', name: 'Divers', color: '#7A7F87', sort_order: 5, is_default: true },
  ]);
  await s.save('wish_categories', [
    { id: 'wc-voy', name: 'Voyages', emoji: '✈️', sort_order: 0 },
    { id: 'wc-nat', name: 'Sorties & nature', emoji: '🌲', sort_order: 1 },
    { id: 'wc-coc', name: 'Soirées cocooning & jeux', emoji: '🛋️', sort_order: 5 },
  ]);
  await s.save('events', [
    { id: 'e1', title: 'Rando', start_at: '2026-11-01T08:00:00Z', end_at: '2026-11-01T12:00:00Z', category_id: 'ev-ext', visibility: 'shared' },
    { id: 'e2', title: 'Rome', start_at: '2026-10-01T00:00:00Z', end_at: '2026-10-05T00:00:00Z', category_id: 'ev-vac', visibility: 'shared' },
    { id: 'e3', title: 'Dentiste', start_at: '2026-11-03T08:00:00Z', end_at: '2026-11-03T09:00:00Z', category_id: 'ev-rdv', visibility: 'personal' },
    { id: 'e4', title: 'Boulot', start_at: '2026-11-04T06:00:00Z', end_at: '2026-11-04T14:00:00Z', category_id: 'ev-travail', visibility: 'personal' },
  ]);
  return s;
}

describe('catégories communes', () => {
  it('aligne le calendrier sur les catégories des envies sans perdre un événement', async () => {
    const s = await legacy();
    await alignCategories(s);

    const ev = (await s.query('event_categories', '1 = 1')) as EventCategory[];
    expect(ev.map((c) => c.name).sort()).toEqual(['RDV perso', 'Soirées cocooning & jeux', 'Sorties & nature', 'Travail', 'Voyages']);
    // même id que la catégorie d'envie
    expect(ev.find((c) => c.name === 'Voyages')!.id).toBe('wc-voy');

    expect(await s.get('events', 'e1')).toMatchObject({ category_id: 'wc-nat', deleted_at: null });
    expect(await s.get('events', 'e2')).toMatchObject({ category_id: 'wc-voy' });
    expect(await s.get('events', 'e3')).toMatchObject({ category_id: 'ev-rdv' }); // gardée : utilisée
    expect(await s.get('events', 'e4')).toMatchObject({ category_id: 'ev-travail' });
    expect(await s.query('events', '1 = 1')).toHaveLength(4);

    expect(await alignCategories(s)).toBe(0); // idempotent
  });

  it('ne fait rien tant que les envies ne sont pas synchronisées', async () => {
    const s = new LocalStore(memoryDb(), 'couple-1', 'me');
    await s.migrate();
    await s.save('event_categories', [{ id: 'ev-ext', name: 'Activités extérieures', color: '#4F8A3C', is_default: true }]);
    expect(await alignCategories(s)).toBe(0);
    expect(await s.get('event_categories', 'ev-ext')).toMatchObject({ deleted_at: null });
  });

  it('crée, renomme et supprime des deux côtés', async () => {
    const s = await legacy();
    await alignCategories(s);
    const id = await saveSharedCategory(s, { name: 'Concerts', emoji: '🎶', color: '#6C5CE7', sortOrder: 9 });
    expect(await s.get('wish_categories', id)).toMatchObject({ name: 'Concerts', emoji: '🎶' });
    expect(await s.get('event_categories', id)).toMatchObject({ name: 'Concerts', color: '#6C5CE7' });

    await saveSharedCategory(s, { id, name: 'Concerts & festivals', emoji: '🎶', color: '#C0392B' });
    const merged = (await sharedCategories(s)).find((c) => c.id === id)!;
    expect(merged).toMatchObject({ name: 'Concerts & festivals', color: '#C0392B', inCalendar: true, inWishes: true });

    await s.save('wishes', [{ id: 'w1', title: 'Les Eurocks', category_id: id, status: 'todo' }]);
    await removeSharedCategory(s, id);
    expect(await s.get('wishes', 'w1')).toMatchObject({ category_id: null, deleted_at: null });
    expect((await sharedCategories(s)).some((c) => c.id === id)).toBe(false);
  });

  it('Travail reste au calendrier seulement', () => {
    const merged = mergeCategories(
      [{ id: 't', name: 'Travail', color: '#4A6FA5', sort_order: 0 } as EventCategory],
      [{ id: 'v', name: 'Voyages', emoji: '✈️', sort_order: 0 } as WishCategory],
    );
    expect(merged.map((c) => [c.name, c.inCalendar, c.inWishes])).toEqual([
      ['Travail', true, false],
      ['Voyages', false, true],
    ]);
  });
});
