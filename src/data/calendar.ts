import { fromKey, shiftRange, toKey, type DateKey } from '@/lib/dates';
import { newId } from '@/lib/id';

import type { LocalStore } from './local';
import type { CalendarEvent, EventCategory, ShiftTemplate } from './tables';

/** Événements qui touchent l'intervalle [from, to[. */
export async function eventsBetween(store: LocalStore, from: Date, to: Date): Promise<CalendarEvent[]> {
  const rows = await store.query(
    'events',
    'start_at < ? AND end_at > ?',
    [to.toISOString(), from.toISOString()],
    'all_day DESC, start_at ASC',
  );
  return rows as CalendarEvent[];
}

export async function categories(store: LocalStore): Promise<EventCategory[]> {
  return (await store.query('event_categories', '1 = 1', [], 'sort_order ASC, name ASC')) as EventCategory[];
}

export async function shiftTemplates(store: LocalStore): Promise<ShiftTemplate[]> {
  return (await store.query('shift_templates', '1 = 1', [], 'sort_order ASC, start_time ASC')) as ShiftTemplate[];
}

/** Catégorie « Travail » (créée par défaut), utilisée pour les créneaux de travail. */
export async function workCategoryId(store: LocalStore): Promise<string | null> {
  const cats = await categories(store);
  return (cats.find((c) => c.is_default && c.name === 'Travail') ?? cats.find((c) => /travail/i.test(c.name)))?.id ?? null;
}

/** Créneaux de travail de `ownerId` dont le début tombe sur l'un des jours donnés. */
export async function shiftEventsOnDays(store: LocalStore, ownerId: string, days: DateKey[]): Promise<CalendarEvent[]> {
  if (days.length === 0) return [];
  const sorted = [...days].sort();
  const from = fromKey(sorted[0]);
  const to = fromKey(sorted[sorted.length - 1]);
  to.setDate(to.getDate() + 1);
  const rows = (await store.query(
    'events',
    'shift_template_id IS NOT NULL AND owner_id = ? AND start_at >= ? AND start_at < ?',
    [ownerId, from.toISOString(), to.toISOString()],
  )) as CalendarEvent[];
  const wanted = new Set(days);
  return rows.filter((e) => wanted.has(toKey(new Date(e.start_at))));
}

export interface BulkResult {
  created: number;
  updated: number;
  deleted: number;
}

/**
 * Saisie en masse : un créneau type posé sur plusieurs jours, en un seul lot.
 * Un jour qui a déjà un créneau de travail le voit remplacé (pas de doublon).
 */
export async function bulkApplyShift(
  store: LocalStore,
  opts: { template: ShiftTemplate; days: DateKey[]; ownerId: string; categoryId: string | null },
): Promise<BulkResult> {
  const batchId = newId();
  const existing = await shiftEventsOnDays(store, opts.ownerId, opts.days);
  const byDay = new Map(existing.map((e) => [toKey(new Date(e.start_at)), e]));
  const rows = opts.days.map((key) => {
    const { start, end } = shiftRange(fromKey(key), opts.template.start_time, opts.template.end_time);
    const prev = byDay.get(key);
    return {
      id: prev?.id ?? newId(),
      title: opts.template.name,
      start_at: start.toISOString(),
      end_at: end.toISOString(),
      all_day: false,
      category_id: opts.categoryId,
      visibility: 'personal' as const,
      owner_id: opts.ownerId,
      shift_template_id: opts.template.id,
      batch_id: batchId,
    };
  });
  await store.save('events', rows);
  return { created: rows.length - byDay.size, updated: byDay.size, deleted: 0 };
}

/** Suppression en masse des créneaux de travail sur les jours choisis (éventuellement d'un seul type). */
export async function bulkDeleteShifts(
  store: LocalStore,
  opts: { days: DateKey[]; ownerId: string; templateId?: string | null },
): Promise<BulkResult> {
  const existing = await shiftEventsOnDays(store, opts.ownerId, opts.days);
  const targets = opts.templateId ? existing.filter((e) => e.shift_template_id === opts.templateId) : existing;
  await store.remove(
    'events',
    targets.map((e) => e.id),
  );
  return { created: 0, updated: 0, deleted: targets.length };
}

/** Recalcule les horaires des événements d'un créneau type après modification de ses heures. */
export async function reflowTemplateEvents(store: LocalStore, template: ShiftTemplate, fromDate = new Date()): Promise<number> {
  const rows = (await store.query('events', 'shift_template_id = ? AND start_at >= ?', [
    template.id,
    new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate()).toISOString(),
  ])) as CalendarEvent[];
  const patches = rows.map((e) => {
    const { start, end } = shiftRange(new Date(e.start_at), template.start_time, template.end_time);
    return { id: e.id, title: template.name, start_at: start.toISOString(), end_at: end.toISOString() };
  });
  if (patches.length) await store.save('events', patches);
  return patches.length;
}
