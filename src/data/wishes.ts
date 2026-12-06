import { allDayRange, fromKey, toKey, type DateKey } from '@/lib/dates';
import { newId } from '@/lib/id';

import type { LocalStore } from './local';
import type { CalendarEvent, Memory, Wish, WishCategory } from './tables';

export async function wishCategories(store: LocalStore): Promise<WishCategory[]> {
  return (await store.query('wish_categories', '1 = 1', [], 'sort_order ASC, name ASC')) as WishCategory[];
}

export async function allWishes(store: LocalStore): Promise<Wish[]> {
  return (await store.query('wishes', '1 = 1', [], 'title COLLATE NOCASE ASC')) as Wish[];
}

/** Catégorie d'événement la plus proche d'une catégorie d'envie (pour l'événement créé quand une envie est faite). */
export function eventCategoryNameFor(wishCategoryName: string | undefined): string {
  const n = (wishCategoryName ?? '').toLowerCase();
  if (/voyage/.test(n)) return 'Vacances';
  if (/sortie|nature|sport|sensation|resto|bar|culture|visite/.test(n)) return 'Activités extérieures';
  if (/cocooning|jeu|créatif|apprentissage/.test(n)) return 'Activités intérieures';
  return 'Divers';
}

/**
 * Coche une envie « faite » : crée (ou réutilise) l'événement du jour dans le calendrier
 * et le souvenir associé. Renvoie l'id du souvenir.
 */
export async function markWishDone(
  store: LocalStore,
  opts: { wish: Wish; day: DateKey; existingEventId?: string | null },
): Promise<{ eventId: string; memoryId: string }> {
  const { wish, day } = opts;
  let eventId = opts.existingEventId ?? null;

  if (!eventId) {
    const cats = (await store.query('event_categories', '1 = 1')) as { id: string; name: string }[];
    const wishCat = wish.category_id ? await store.get('wish_categories', wish.category_id) : null;
    const wanted = eventCategoryNameFor(wishCat?.name ?? undefined);
    const categoryId = cats.find((c) => c.name === wanted)?.id ?? null;
    const { start, end } = allDayRange(fromKey(day));
    eventId = newId();
    await store.save('events', [
      {
        id: eventId,
        title: wish.title,
        start_at: start.toISOString(),
        end_at: end.toISOString(),
        all_day: true,
        category_id: categoryId,
        visibility: 'shared',
        wish_id: wish.id,
      },
    ]);
  } else {
    await store.save('events', [{ id: eventId, wish_id: wish.id }]);
  }

  await store.save('wishes', [{ id: wish.id, status: 'done', done_on: day }]);

  const existing = (await store.query('memories', 'wish_id = ?', [wish.id])) as Memory[];
  const memoryId = existing[0]?.id ?? newId();
  await store.save('memories', [{ id: memoryId, wish_id: wish.id, happened_on: day, notes: existing[0]?.notes ?? null }]);
  return { eventId, memoryId };
}

/** Événements du calendrier liés à une envie. */
export async function linkedEvents(store: LocalStore, wishId: string): Promise<CalendarEvent[]> {
  return (await store.query('events', 'wish_id = ?', [wishId], 'start_at ASC')) as CalendarEvent[];
}

/**
 * Décoche : l'envie repasse « à faire ». Les événements liés sont supprimés ou simplement détachés.
 * Le souvenir (notes, photos) est conservé, masqué tant que l'envie n'est pas refaite.
 */
export async function markWishTodo(store: LocalStore, opts: { wish: Wish; deleteEvents: boolean }): Promise<void> {
  const events = await linkedEvents(store, opts.wish.id);
  if (opts.deleteEvents) await store.remove('events', events.map((e) => e.id));
  else if (events.length) await store.save('events', events.map((e) => ({ id: e.id, wish_id: null })));
  await store.save('wishes', [{ id: opts.wish.id, status: 'todo', done_on: null }]);
}

export function todayKey(): DateKey {
  return toKey(new Date());
}
