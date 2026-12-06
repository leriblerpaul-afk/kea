import type { LocalStore } from './local';
import { photosOf, type PhotoItem } from './photos';
import type { Memory } from './tables';

export interface MemoryCard {
  memory: Memory;
  wishTitle: string | null;
  wishId: string | null;
  emoji: string | null;
  categoryName: string | null;
  photos: PhotoItem[];
}

// Un souvenir n'est visible que si son envie est (encore) cochée : décocher le met de côté,
// recocher la même envie le fait réapparaître avec ses notes et ses photos.
const VISIBLE = `m.deleted_at IS NULL AND (m.wish_id IS NULL OR w.status = 'done')`;

/** Frise des souvenirs, du plus récent au plus ancien. */
export async function memoryTimeline(store: LocalStore): Promise<MemoryCard[]> {
  const rows = await store.db.all<{ id: string; wish_title: string | null; emoji: string | null; category_name: string | null }>(
    `SELECT m.id AS id, w.title AS wish_title, c.emoji AS emoji, c.name AS category_name
       FROM memories m
       LEFT JOIN wishes w ON w.id = m.wish_id AND w.deleted_at IS NULL
       LEFT JOIN wish_categories c ON c.id = w.category_id
      WHERE ${VISIBLE}
      ORDER BY m.happened_on DESC, m.created_at DESC`,
  );
  const out: MemoryCard[] = [];
  for (const r of rows) {
    const memory = (await store.get('memories', r.id)) as Memory;
    out.push({
      memory,
      wishTitle: r.wish_title,
      wishId: memory.wish_id,
      emoji: r.emoji,
      categoryName: r.category_name,
      photos: await photosOf(store, r.id),
    });
  }
  return out;
}

export async function memoryCard(store: LocalStore, id: string): Promise<MemoryCard | null> {
  const memory = (await store.get('memories', id)) as Memory | null;
  if (!memory || memory.deleted_at) return null;
  const wish = memory.wish_id ? await store.get('wishes', memory.wish_id) : null;
  const cat = wish?.category_id ? await store.get('wish_categories', wish.category_id) : null;
  return {
    memory,
    wishTitle: wish?.title ?? null,
    wishId: memory.wish_id,
    emoji: cat?.emoji ?? null,
    categoryName: cat?.name ?? null,
    photos: await photosOf(store, id),
  };
}

/** Regroupe par mois (« juillet 2026 ») pour les en-têtes de la frise. */
export function groupByMonth<T extends { memory: Pick<Memory, 'happened_on'> }>(cards: T[]): { key: string; data: T[] }[] {
  const groups: { key: string; data: T[] }[] = [];
  for (const c of cards) {
    const key = c.memory.happened_on.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.data.push(c);
    else groups.push({ key, data: [c] });
  }
  return groups;
}
