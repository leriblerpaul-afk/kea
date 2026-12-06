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

/**
 * Coche une envie « faite » : crée (ou réutilise) l'événement du jour dans le calendrier
 * et le souvenir associé. Si le jour est encore à venir, l'envie est seulement
 * planifiée : elle passera « faite » une fois la date passée (voir `settleWishes`).
 * Renvoie l'id du souvenir (null si planifiée).
 */
export async function markWishDone(
  store: LocalStore,
  opts: { wish: Wish; day: DateKey; existingEventId?: string | null; planned?: boolean },
): Promise<{ eventId: string; memoryId: string | null }> {
  const { wish, day } = opts;
  let eventId = opts.existingEventId ?? null;

  if (!eventId) {
    // Catégories communes : la catégorie de l'envie a le même id dans le calendrier.
    const categoryId = wish.category_id && (await store.query('event_categories', 'id = ?', [wish.category_id])).length ? wish.category_id : null;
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

  if (opts.planned ?? day > todayKey()) {
    if (wish.status === 'done') await store.save('wishes', [{ id: wish.id, status: 'todo', done_on: null }]);
    return { eventId, memoryId: null };
  }
  const memoryId = await completeWish(store, wish, day);
  return { eventId, memoryId };
}

/** Passe l'envie « faite » à ce jour et crée ou met à jour son souvenir. */
async function completeWish(store: LocalStore, wish: Wish, day: DateKey): Promise<string> {
  await store.save('wishes', [{ id: wish.id, status: 'done', done_on: day }]);
  const existing = (await store.query('memories', 'wish_id = ?', [wish.id])) as Memory[];
  // Un nouveau souvenir prend l'id de l'envie : si les deux téléphones le créent, c'est la même ligne.
  const memoryId = existing[0]?.id ?? wish.id;
  await store.save('memories', [{ id: memoryId, wish_id: wish.id, happened_on: day, notes: existing[0]?.notes ?? null }]);
  return memoryId;
}

/** Jour (local) de fin d'un événement : pour une journée entière, le dernier jour inclus. */
function lastDayOf(e: CalendarEvent): DateKey {
  const end = new Date(e.end_at);
  return toKey(e.all_day ? new Date(end.getTime() - 1) : end);
}

/** Prochaine date prévue des envies à faire liées à un événement à venir (wishId → jour). */
export async function plannedDays(store: LocalStore): Promise<Map<string, DateKey>> {
  const today = todayKey();
  const events = (await store.query('events', 'wish_id IS NOT NULL', [], 'start_at ASC')) as CalendarEvent[];
  const out = new Map<string, DateKey>();
  for (const e of events) {
    const day = toKey(new Date(e.start_at));
    if (lastDayOf(e) >= today && !out.has(e.wish_id!)) out.set(e.wish_id!, day);
  }
  return out;
}

/**
 * Remet les envies à l'heure (idempotent, relancé après chaque synchro et au retour dans l'app) :
 * - une envie cochée pour une date encore à venir repasse « à faire » (planifiée) ;
 * - une envie à faire dont l'événement lié est terminé passe « faite » à sa date.
 * Renvoie le nombre d'envies modifiées.
 */
export async function settleWishes(store: LocalStore, now = new Date()): Promise<number> {
  if (!store.couple) return 0;
  const today = toKey(now);
  let changes = 0;

  const early = (await store.query('wishes', "status = 'done' AND done_on > ?", [today])) as Wish[];
  if (early.length) {
    await store.save('wishes', early.map((w) => ({ id: w.id, status: 'todo', done_on: null })));
    changes += early.length;
  }

  const events = (await store.query('events', 'wish_id IS NOT NULL AND end_at <= ?', [now.toISOString()], 'start_at ASC')) as CalendarEvent[];
  const seen = new Set<string>();
  for (const e of events) {
    if (seen.has(e.wish_id!)) continue;
    seen.add(e.wish_id!);
    const wish = (await store.get('wishes', e.wish_id!)) as Wish | null;
    if (!wish || wish.deleted_at || wish.status === 'done') continue;
    await completeWish(store, wish, toKey(new Date(e.start_at)));
    changes += 1;
  }
  return changes;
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
