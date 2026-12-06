import { LocalStore } from '../local';
import type { Wish } from '../tables';
import { linkedEvents, markWishDone, markWishTodo, plannedDays, settleWishes } from '../wishes';
import { memoryDb } from './support/helpers';

let mockCounter = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `id-${++mockCounter}` }));

// « Aujourd'hui » = 31 décembre 2026 à midi
const NOW = new Date(2026, 11, 31, 12);
beforeEach(() => jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] }));
afterEach(() => jest.useRealTimers());

async function setup() {
  const s = new LocalStore(memoryDb(), 'couple-1', 'me');
  await s.migrate();
  // Catégorie commune : même id côté envies et côté calendrier
  await s.save('wish_categories', [{ id: 'wc-resto', name: 'Restos & bars', emoji: '🍽️' }]);
  await s.save('event_categories', [{ id: 'wc-resto', name: 'Restos & bars', color: '#D35400' }]);
  const [w] = await s.save('wishes', [{ id: 'w1', title: 'Manger au Comtois', category_id: 'wc-resto', status: 'todo' }]);
  return { s, wish: w as Wish };
}

describe('cocher une envie', () => {
  it("crée l'événement du jour (avec la catégorie de l'envie) et le souvenir", async () => {
    const { s, wish } = await setup();
    const { eventId, memoryId } = await markWishDone(s, { wish, day: '2026-12-12' });
    const ev = await s.get('events', eventId);
    expect(ev).toMatchObject({ title: 'Manger au Comtois', all_day: true, category_id: 'wc-resto', wish_id: 'w1', visibility: 'shared' });
    expect(new Date(ev!.start_at!)).toEqual(new Date(2026, 11, 12));
    expect(await s.get('wishes', 'w1')).toMatchObject({ status: 'done', done_on: '2026-12-12' });
    expect(await s.get('memories', memoryId!)).toMatchObject({ wish_id: 'w1', happened_on: '2026-12-12' });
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

describe('envie prévue dans le calendrier', () => {
  async function planFor(s: LocalStore, wish: Wish, start: Date, end: Date) {
    await s.save('events', [{ id: 'e-plan', title: wish.title, start_at: start.toISOString(), end_at: end.toISOString(), visibility: 'shared' }]);
    return markWishDone(s, { wish, day: '2027-01-10', existingEventId: 'e-plan', planned: end.getTime() > Date.now() });
  }

  it("reste « à faire » tant que la date n'est pas passée", async () => {
    const { s, wish } = await setup();
    const res = await planFor(s, wish, new Date(2027, 0, 10, 19), new Date(2027, 0, 10, 22));
    expect(res.memoryId).toBeNull();
    expect(await s.get('wishes', 'w1')).toMatchObject({ status: 'todo', done_on: null });
    expect(await s.query('memories', 'wish_id = ?', ['w1'])).toHaveLength(0);
    expect((await plannedDays(s)).get('w1')).toBe('2027-01-10');
    expect(await settleWishes(s)).toBe(0);
  });

  it('passe « faite » à sa date une fois l’événement terminé', async () => {
    const { s, wish } = await setup();
    await planFor(s, wish, new Date(2027, 0, 10, 19), new Date(2027, 0, 10, 22));
    expect(await settleWishes(s, new Date(2027, 0, 10, 21))).toBe(0); // encore en cours
    expect(await settleWishes(s, new Date(2027, 0, 11, 8))).toBe(1);
    expect(await s.get('wishes', 'w1')).toMatchObject({ status: 'done', done_on: '2027-01-10' });
    const memories = await s.query('memories', 'wish_id = ?', ['w1']);
    expect(memories).toHaveLength(1);
    expect(memories[0]).toMatchObject({ id: 'w1', happened_on: '2027-01-10' });
    expect(await settleWishes(s, new Date(2027, 0, 12))).toBe(0); // idempotent
  });

  it('une envie déjà cochée pour une date future repasse « à faire »', async () => {
    const { s } = await setup();
    await s.save('wishes', [{ id: 'w1', status: 'done', done_on: '2027-02-01' }]);
    expect(await settleWishes(s)).toBe(1);
    expect(await s.get('wishes', 'w1')).toMatchObject({ status: 'todo', done_on: null });
  });

  it('déplacer dans le futur l’événement d’une envie faite la remet à faire', async () => {
    const { s, wish } = await setup();
    const { eventId } = await markWishDone(s, { wish, day: '2026-12-12' });
    const done = (await s.get('wishes', 'w1')) as Wish;
    await markWishDone(s, { wish: done, day: '2027-03-01', existingEventId: eventId, planned: true });
    expect(await s.get('wishes', 'w1')).toMatchObject({ status: 'todo', done_on: null });
  });
});
