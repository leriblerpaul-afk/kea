import type { Wish, WishCategory } from '@/data/tables';

import { DEFAULT_FILTER, filterWishes, normalize, pickRandom, progress, progressLabel, sortWishes } from '../wishFilters';

const cat = (id: string, name: string, sort_order: number) => ({ id, name, emoji: '✨', sort_order }) as WishCategory;
const wish = (p: Partial<Wish>) =>
  ({ id: p.title, status: 'todo', is_favorite: false, budget: null, category_id: null, description: null, location: null, created_at: '2026-01-01', ...p }) as Wish;

const cats = [cat('voy', 'Voyages', 0), cat('resto', 'Restos & bars', 3)];
const wishes = [
  wish({ title: 'Explorer Rome', category_id: 'voy', budget: 3 }),
  wish({ title: 'Manger au Comtois', category_id: 'resto', budget: 2, location: 'Besançon', is_favorite: true }),
  wish({ title: 'Explorer la Corse', category_id: 'voy', budget: 3, status: 'done', created_at: '2026-05-01' }),
  wish({ title: 'Écrire une histoire', budget: 1 }),
];

describe('liste des envies', () => {
  it('cherche sans tenir compte des accents ni de la casse', () => {
    expect(normalize('Écrire Forêt')).toBe('ecrire foret');
    expect(filterWishes(wishes, { ...DEFAULT_FILTER, status: 'tout', search: 'ecrire' }).map((w) => w.title)).toEqual(['Écrire une histoire']);
    expect(filterWishes(wishes, { ...DEFAULT_FILTER, status: 'tout', search: 'besancon' })).toHaveLength(1);
  });

  it('filtre par statut, catégorie et favoris', () => {
    expect(filterWishes(wishes, DEFAULT_FILTER)).toHaveLength(3);
    expect(filterWishes(wishes, { ...DEFAULT_FILTER, status: 'done' }).map((w) => w.title)).toEqual(['Explorer la Corse']);
    expect(filterWishes(wishes, { ...DEFAULT_FILTER, status: 'tout', categoryId: 'voy' })).toHaveLength(2);
    expect(filterWishes(wishes, { ...DEFAULT_FILTER, favoritesOnly: true }).map((w) => w.title)).toEqual(['Manger au Comtois']);
  });

  it('trie', () => {
    expect(sortWishes(wishes, 'titre', cats).map((w) => w.title)).toEqual(['Écrire une histoire', 'Explorer la Corse', 'Explorer Rome', 'Manger au Comtois']);
    expect(sortWishes(wishes, 'budget', cats)[0].title).toBe('Écrire une histoire');
    expect(sortWishes(wishes, 'recent', cats)[0].title).toBe('Explorer la Corse');
    expect(sortWishes(wishes, 'favoris', cats)[0].title).toBe('Manger au Comtois');
    expect(sortWishes(wishes, 'categorie', cats).map((w) => w.category_id)).toEqual(['voy', 'voy', 'resto', null]);
  });

  it('compte les aventures vécues, au total et par catégorie', () => {
    const p = progress(wishes, cats);
    expect(p).toMatchObject({ done: 1, total: 4 });
    expect(p.byCategory.map((b) => [b.category?.name ?? 'Sans catégorie', b.done, b.total])).toEqual([
      ['Voyages', 1, 2],
      ['Restos & bars', 0, 1],
      ['Sans catégorie', 0, 1],
    ]);
    expect(progressLabel(12, 58)).toBe('12 aventures vécues sur 58');
    expect(progressLabel(1, 58)).toBe('1 aventure vécue sur 58');
  });

  it('tire au hasard', () => {
    expect(pickRandom([], () => 0.5)).toBeNull();
    expect(pickRandom(['a', 'b', 'c'], () => 0.99)).toBe('c');
    expect(pickRandom(['a', 'b', 'c'], () => 0)).toBe('a');
  });
});
