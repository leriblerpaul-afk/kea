import type { Wish, WishCategory } from '@/data/tables';

export type StatusFilter = 'tout' | 'todo' | 'done';
export type SortKey = 'categorie' | 'titre' | 'recent' | 'budget' | 'favoris';

export interface WishFilter {
  search: string;
  categoryId: string | null;
  status: StatusFilter;
  favoritesOnly: boolean;
  sort: SortKey;
}

export const DEFAULT_FILTER: WishFilter = { search: '', categoryId: null, status: 'todo', favoritesOnly: false, sort: 'categorie' };

/** Minuscules sans accents, pour chercher « foret » et trouver « forêt ». */
export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

export function filterWishes(wishes: Wish[], f: WishFilter): Wish[] {
  const q = normalize(f.search.trim());
  return wishes.filter((w) => {
    if (f.status !== 'tout' && w.status !== f.status) return false;
    if (f.categoryId && w.category_id !== f.categoryId) return false;
    if (f.favoritesOnly && !w.is_favorite) return false;
    if (q) {
      const hay = normalize(`${w.title} ${w.description ?? ''} ${w.location ?? ''}`);
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function sortWishes(wishes: Wish[], sort: SortKey, categories: WishCategory[]): Wish[] {
  const order = new Map(categories.map((c, i) => [c.id, c.sort_order ?? i]));
  const byTitle = (a: Wish, b: Wish) => a.title.localeCompare(b.title, 'fr', { sensitivity: 'base' });
  const list = [...wishes];
  switch (sort) {
    case 'titre':
      return list.sort(byTitle);
    case 'recent':
      return list.sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')) || byTitle(a, b));
    case 'budget':
      return list.sort((a, b) => (a.budget ?? 99) - (b.budget ?? 99) || byTitle(a, b));
    case 'favoris':
      return list.sort((a, b) => Number(b.is_favorite) - Number(a.is_favorite) || byTitle(a, b));
    case 'categorie':
    default:
      return list.sort(
        (a, b) => (order.get(a.category_id ?? '') ?? 999) - (order.get(b.category_id ?? '') ?? 999) || Number(b.is_favorite) - Number(a.is_favorite) || byTitle(a, b),
      );
  }
}

export interface CategoryProgress {
  category: WishCategory | null;
  done: number;
  total: number;
}

export function progress(wishes: Wish[], categories: WishCategory[]): { done: number; total: number; byCategory: CategoryProgress[] } {
  const byCategory: CategoryProgress[] = categories.map((category) => {
    const list = wishes.filter((w) => w.category_id === category.id);
    return { category, total: list.length, done: list.filter((w) => w.status === 'done').length };
  });
  const orphans = wishes.filter((w) => !w.category_id || !categories.some((c) => c.id === w.category_id));
  if (orphans.length) byCategory.push({ category: null, total: orphans.length, done: orphans.filter((w) => w.status === 'done').length });
  return { done: wishes.filter((w) => w.status === 'done').length, total: wishes.length, byCategory: byCategory.filter((p) => p.total > 0) };
}

/** « 12 aventures vécues sur 58 » */
export function progressLabel(done: number, total: number): string {
  return `${done} aventure${done > 1 ? 's' : ''} vécue${done > 1 ? 's' : ''} sur ${total}`;
}

export function budgetLabel(budget: number | null | undefined): string {
  return budget ? '€'.repeat(budget) : '';
}

/** Tire une envie au hasard parmi celles à faire (random injectable pour les tests). */
export function pickRandom<T>(list: T[], random: () => number = Math.random): T | null {
  if (list.length === 0) return null;
  return list[Math.min(list.length - 1, Math.floor(random() * list.length))];
}
