import { newId } from '@/lib/id';

import type { LocalStore } from './local';
import type { CalendarEvent, EventCategory, Wish, WishCategory } from './tables';

/**
 * Catégories communes au calendrier et aux 10 000 choses.
 *
 * Une catégorie partagée = une ligne `wish_categories` (nom, emoji) et une ligne
 * `event_categories` (nom, couleur) avec le MÊME id. Une catégorie sans envie
 * (ex. Travail) n'existe que côté calendrier.
 */
export interface SharedCategory {
  id: string;
  name: string;
  emoji: string | null; // null : calendrier seulement
  color: string;
  sortOrder: number;
  inCalendar: boolean;
  inWishes: boolean;
}

/** Couleur proposée pour les catégories d'envies d'origine. */
const DEFAULT_COLORS: [RegExp, string][] = [
  [/voyage/i, '#E2B33C'],
  [/nature|sortie/i, '#4F8A3C'],
  [/sport|sensation/i, '#C0392B'],
  [/resto|bar/i, '#D35400'],
  [/culture|visite/i, '#9C5BA5'],
  [/cocooning|jeu/i, '#8D6E63'],
  [/créatif|creatif|apprentissage/i, '#00727E'],
  [/fête|fete|tradition/i, '#E7A6BA'],
  [/famille|nous deux/i, '#E74C3C'],
];
const FALLBACK_COLORS = ['#3498DB', '#27AE60', '#F39C12', '#6C5CE7', '#1ABC9C', '#C9822B'];

export function defaultColorFor(name: string, index = 0): string {
  return DEFAULT_COLORS.find(([re]) => re.test(name))?.[1] ?? FALLBACK_COLORS[index % FALLBACK_COLORS.length];
}

/** Anciennes catégories d'origine du calendrier → catégorie d'envie qui les remplace. */
const OLD_DEFAULTS: Record<string, RegExp | null> = {
  'Activités extérieures': /nature|sortie/i,
  'Activités intérieures': /cocooning|jeu/i,
  Vacances: /voyage/i,
  'RDV perso': null, // gardée si des événements l'utilisent
  Divers: null,
};

export function mergeCategories(eventCats: EventCategory[], wishCats: WishCategory[]): SharedCategory[] {
  const byId = new Map<string, SharedCategory>();
  for (const e of eventCats) {
    byId.set(e.id, { id: e.id, name: e.name, emoji: null, color: e.color, sortOrder: e.sort_order ?? 0, inCalendar: true, inWishes: false });
  }
  wishCats.forEach((w, i) => {
    const existing = byId.get(w.id);
    if (existing) Object.assign(existing, { name: w.name, emoji: w.emoji, inWishes: true });
    else byId.set(w.id, { id: w.id, name: w.name, emoji: w.emoji, color: defaultColorFor(w.name, i), sortOrder: (w.sort_order ?? 0) + 1, inCalendar: false, inWishes: true });
  });
  return [...byId.values()].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'fr'));
}

export async function sharedCategories(store: LocalStore): Promise<SharedCategory[]> {
  const [ev, wi] = await Promise.all([
    store.query('event_categories', '1 = 1', [], 'sort_order ASC, name ASC'),
    store.query('wish_categories', '1 = 1', [], 'sort_order ASC, name ASC'),
  ]);
  return mergeCategories(ev as EventCategory[], wi as WishCategory[]);
}

/** Crée ou modifie une catégorie des deux côtés. */
export async function saveSharedCategory(
  store: LocalStore,
  cat: { id?: string; name: string; emoji: string | null; color: string; sortOrder?: number },
): Promise<string> {
  const id = cat.id ?? newId();
  const name = cat.name.trim();
  const isNew = !cat.id;
  const sort = cat.sortOrder ?? 0;
  await store.save('event_categories', [{ id, name, color: cat.color, ...(isNew ? { sort_order: sort, is_default: false } : {}) }]);
  if (cat.emoji !== null) {
    const existing = await store.get('wish_categories', id);
    await store.save('wish_categories', [{ id, name, emoji: cat.emoji || '✨', ...(existing ? {} : { sort_order: Math.max(0, sort - 1) }) }]);
  }
  return id;
}

/** Supprime une catégorie : événements et envies restent, sans catégorie. */
export async function removeSharedCategory(store: LocalStore, id: string): Promise<void> {
  const events = (await store.query('events', 'category_id = ?', [id])) as CalendarEvent[];
  if (events.length) await store.save('events', events.map((e) => ({ id: e.id, category_id: null })));
  const wishes = (await store.query('wishes', 'category_id = ?', [id])) as Wish[];
  if (wishes.length) await store.save('wishes', wishes.map((w) => ({ id: w.id, category_id: null })));
  if (await store.get('event_categories', id)) await store.remove('event_categories', [id]);
  if (await store.get('wish_categories', id)) await store.remove('wish_categories', [id]);
}

/**
 * Met les catégories du calendrier en phase avec celles des envies (idempotent,
 * relancé après chaque synchro ; les deux téléphones aboutissent au même résultat) :
 * 1. chaque catégorie d'envie a sa jumelle dans le calendrier (même id) ;
 * 2. les anciennes catégories d'origine (Activités extérieures…) passent leurs
 *    événements à la catégorie équivalente puis disparaissent. Rien n'est perdu :
 *    RDV perso et Divers restent tant qu'un événement les utilise.
 * Renvoie le nombre de lignes modifiées.
 */
export async function alignCategories(store: LocalStore): Promise<number> {
  if (!store.couple) return 0;
  const wishCats = (await store.query('wish_categories', '1 = 1', [], 'sort_order ASC')) as WishCategory[];
  if (wishCats.length === 0) return 0; // pas encore synchronisé
  let changes = 0;

  const missing: WishCategory[] = [];
  for (const w of wishCats) if (!(await store.get('event_categories', w.id))) missing.push(w);
  if (missing.length) {
    await store.save(
      'event_categories',
      missing.map((w) => ({ id: w.id, name: w.name, color: defaultColorFor(w.name, w.sort_order ?? 0), sort_order: (w.sort_order ?? 0) + 1, is_default: false })),
    );
    changes += missing.length;
  }

  const eventCats = (await store.query('event_categories', 'is_default = 1')) as EventCategory[];
  for (const old of eventCats) {
    if (!(old.name in OLD_DEFAULTS)) continue;
    const target = OLD_DEFAULTS[old.name];
    const replacement = target ? wishCats.find((w) => target.test(w.name)) : undefined;
    const events = (await store.query('events', 'category_id = ?', [old.id])) as CalendarEvent[];
    if (events.length && !replacement) continue; // on garde la catégorie, elle sert encore
    if (events.length && replacement) {
      await store.save('events', events.map((e) => ({ id: e.id, category_id: replacement.id })));
      changes += events.length;
    }
    await store.remove('event_categories', [old.id]);
    changes += 1;
  }
  return changes;
}
