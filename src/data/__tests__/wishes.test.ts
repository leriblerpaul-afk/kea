import { LocalStore } from '../local';
import type { Wish } from '../tables';
import { linkedEvents, markWishDone, markWishTodo } from '../wishes';
import { memoryDb } from './support/helpers';

let mockCounter = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `id-${++mockCounter}` }));

async function setup() {
  const s = new LocalStore(memoryDb(), 'couple-1', 'me');
  await s.migrate();
  await s.save('event_categories', [
    { id: 'cat-ext', name: 'Activités extérieures', color: '#4F8A3C' },
    { id: 'cat-vac', name: 'Vacances', color: '#E2B33C' },
  ]);
  await s.save('wish_categories', [{ id: 'wc-resto', name: 'Restos & bars', emoji: '🍽️' }]);
  const [w] = await s.save('wishes', [{ id: 'w1', title: 'Manger au Comtois', category_id: 'wc-resto', status: 'todo' }]);
  return { s, wish: w as Wish };
}

describe('cocher une envie', () => {
  it("crée l'événement du jour et le souvenir", async () => {
    const { s, wish } = await setup();
    const { eventId, memoryId } = await markWishDone(s, { wish, day: '2026-12-12' });
    const ev = await s.get('events', eventId);
    expect(ev).toMatchObject({ title: 'Manger au Comtois', all_day: true, category_id: 'cat-ext', wish_id: 'w1', visibility: 'shared' });
    expect(new Date(ev!.start_at!)).toEqual(new Date(2026, 11, 12));
    expect(await s.get('wishes', 'w1')).toMatchObject({ status: 'done', done_on: '2026-12-12' });
    expect(await s.get('memories', memoryId)).toMatchObject({ wish_id: 'w1', happened_on: '2026-12-12' });
  });

  it('réutilise un événement existant (lien depuis le calendrier)', async () => {
    const { s, wish } = await setup();
    await s.save('events', [{ id: 'e-cal', title: 'Dîner', start_at: '2026-12-20T18:00:00Z', end_at: '2026-12-20T21:00:00Z', visibility: 'shared' }]);
    await markWishDone(s, { wish, day: '2026-12-20', existingEventId: 'e-cal' });
    expect((await linkedEvents(s, 'w1')).map((e) => e.id)).toEqual(['e-cal']);
  });

  it("décocher remet à faire, en supprimant ou en gardant l'événement", async () => {
    const { s, wish } = await setup();
    const { eventId } = await markWishDone(s, { wish, day: '2026-12-12' });
    await markWishTodo(s, { wish, deleteEvents: false });
    expect(await s.get('wishes', 'w1')).toMatchObject({ status: 'todo', done_on: null });
    expect(await s.get('events', eventId)).toMatchObject({ wish_id: null, deleted_at: null });

    const again = await markWishDone(s, { wish, day: '2026-12-13' });
    await markWishTodo(s, { wish, deleteEvents: true });
    expect((await s.get('events', again.eventId))!.deleted_at).toBeTruthy();
    // le souvenir est conservé (un seul par envie)
    expect(await s.query('memories', 'wish_id = ?', ['w1'])).toHaveLength(1);
  });
});
