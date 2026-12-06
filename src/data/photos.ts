import { photoStoragePath } from '@/lib/photoMath';

import { nowIso, type LocalStore } from './local';
import type { MemoryPhoto } from './tables';

/** Photo compressée prête à être ajoutée (fichier déjà dans le dossier local de l'app). */
export interface LocalPhoto {
  id: string;
  uri: string;
  width: number;
  height: number;
  size: number;
}

/** Photo telle qu'affichée : déjà en ligne, ou encore en attente d'envoi. */
export interface PhotoItem {
  id: string;
  memory_id: string;
  storage_path: string;
  width: number | null;
  height: number | null;
  sort_order: number;
  created_by: string | null;
  /** Fichier encore seulement sur ce téléphone. */
  pending: boolean;
  /** L'envoi a été refusé par le serveur (fichier trop lourd, etc.). */
  failed: boolean;
}

export interface GalleryPhoto extends PhotoItem {
  happened_on: string;
  wish_title: string | null;
}

/** Erreur d'envoi : `permanent` = inutile de réessayer tel quel. */
export class PhotoRemoteError extends Error {
  constructor(
    message: string,
    readonly permanent: boolean,
  ) {
    super(message);
  }
}

export interface PhotoRemote {
  upload(storagePath: string, localUri: string): Promise<void>;
  remove(storagePaths: string[]): Promise<void>;
}

interface QueueRow {
  id: string;
  op: 'upload' | 'delete';
  memory_id: string | null;
  storage_path: string;
  local_uri: string | null;
  size_bytes: number | null;
  width: number | null;
  height: number | null;
  sort_order: number | null;
  attempts: number;
  last_error: string | null;
}

/** Après autant d'échecs définitifs, une photo n'est plus retentée automatiquement. */
const MAX_PERMANENT_ATTEMPTS = 3;

/** Ajoute des photos à un souvenir : visibles tout de suite, envoyées dès que le réseau le permet. */
export async function queuePhotos(store: LocalStore, memoryId: string, photos: LocalPhoto[]): Promise<void> {
  if (!store.couple) throw new Error('Aucun espace couple actif');
  if (photos.length === 0) return;
  const existing = await photosOf(store, memoryId);
  let order = existing.reduce((m, p) => Math.max(m, p.sort_order), -1);
  const now = nowIso();
  await store.db.transaction(async () => {
    for (const p of photos) {
      order++;
      await store.db.run(
        `INSERT OR REPLACE INTO photo_queue (id, op, memory_id, storage_path, local_uri, size_bytes, width, height, sort_order, created_at)
         VALUES (?, 'upload', ?, ?, ?, ?, ?, ?, ?, ?)`,
        [p.id, memoryId, photoStoragePath(store.couple!, memoryId, p.id), p.uri, p.size, p.width, p.height, order, now],
      );
    }
  });
  store.notify(['memory_photos']);
}

function pendingItem(q: QueueRow): PhotoItem {
  return {
    id: q.id,
    memory_id: q.memory_id ?? '',
    storage_path: q.storage_path,
    width: q.width,
    height: q.height,
    sort_order: q.sort_order ?? 0,
    created_by: null,
    pending: true,
    failed: q.last_error !== null && q.attempts >= MAX_PERMANENT_ATTEMPTS,
  };
}

function onlineItem(p: MemoryPhoto): PhotoItem {
  return {
    id: p.id,
    memory_id: p.memory_id,
    storage_path: p.storage_path,
    width: p.width,
    height: p.height,
    sort_order: p.sort_order ?? 0,
    created_by: p.created_by,
    pending: false,
    failed: false,
  };
}

/** Photos d'un souvenir, en ligne et en attente, dans l'ordre d'ajout. */
export async function photosOf(store: LocalStore, memoryId: string): Promise<PhotoItem[]> {
  const online = (await store.query('memory_photos', 'memory_id = ? AND deleted_at IS NULL', [memoryId])) as MemoryPhoto[];
  const queued = await store.db.all<QueueRow>(`SELECT * FROM photo_queue WHERE op = 'upload' AND memory_id = ?`, [memoryId]);
  return [...online.map(onlineItem), ...queued.map(pendingItem)].sort((a, b) => a.sort_order - b.sort_order);
}

/** Toutes les photos des souvenirs visibles (galerie), les plus récentes d'abord. */
export async function galleryPhotos(store: LocalStore): Promise<GalleryPhoto[]> {
  const visible = `m.deleted_at IS NULL AND (m.wish_id IS NULL OR w.status = 'done')`;
  const online = await store.db.all<MemoryPhoto & { happened_on: string; wish_title: string | null }>(
    `SELECT p.*, m.happened_on AS happened_on, w.title AS wish_title
       FROM memory_photos p
       JOIN memories m ON m.id = p.memory_id
       LEFT JOIN wishes w ON w.id = m.wish_id AND w.deleted_at IS NULL
      WHERE p.deleted_at IS NULL AND ${visible}`,
  );
  const queued = await store.db.all<QueueRow & { happened_on: string; wish_title: string | null }>(
    `SELECT q.*, m.happened_on AS happened_on, w.title AS wish_title
       FROM photo_queue q
       JOIN memories m ON m.id = q.memory_id
       LEFT JOIN wishes w ON w.id = m.wish_id AND w.deleted_at IS NULL
      WHERE q.op = 'upload' AND ${visible}`,
  );
  const items: GalleryPhoto[] = [
    ...online.map((p) => ({ ...onlineItem(p), happened_on: p.happened_on, wish_title: p.wish_title })),
    ...queued.map((q) => ({ ...pendingItem(q), happened_on: q.happened_on, wish_title: q.wish_title })),
  ];
  return items.sort((a, b) => b.happened_on.localeCompare(a.happened_on) || a.sort_order - b.sort_order);
}

/**
 * Supprime une photo. Encore en attente : on l'oublie simplement.
 * En ligne : la ligne est supprimée (synchro) et le fichier sera effacé du stockage au prochain passage.
 */
export async function deletePhoto(store: LocalStore, photo: Pick<PhotoItem, 'id' | 'storage_path' | 'pending'>): Promise<void> {
  if (photo.pending) {
    await store.db.run('DELETE FROM photo_queue WHERE id = ?', [photo.id]);
    store.notify(['memory_photos']);
    return;
  }
  await store.db.run(
    `INSERT OR REPLACE INTO photo_queue (id, op, storage_path, created_at) VALUES (?, 'delete', ?, ?)`,
    [`del:${photo.id}`, photo.storage_path, nowIso()],
  );
  await store.remove('memory_photos', [photo.id]);
}

export async function pendingPhotoCount(store: LocalStore): Promise<number> {
  const rows = await store.db.all<{ n: number }>(`SELECT COUNT(*) AS n FROM photo_queue WHERE op = 'upload'`);
  return Number(rows[0]?.n ?? 0);
}

const running = new WeakSet<LocalStore>();

export interface QueueResult {
  uploaded: number;
  deleted: number;
  failed: number;
  stoppedOffline: boolean;
}

/**
 * Vide la file des photos : envoie les fichiers puis crée les lignes memory_photos
 * (le partenaire ne voit une photo qu'une fois son fichier en ligne), puis efface les fichiers supprimés.
 * À appeler avant la synchro des données.
 */
export async function processPhotoQueue(store: LocalStore, remote: PhotoRemote): Promise<QueueResult> {
  const result: QueueResult = { uploaded: 0, deleted: 0, failed: 0, stoppedOffline: false };
  if (running.has(store) || !store.couple) return result;
  running.add(store);
  try {
    const uploads = await store.db.all<QueueRow>(
      `SELECT * FROM photo_queue WHERE op = 'upload' AND attempts < ? ORDER BY created_at, sort_order`,
      [MAX_PERMANENT_ATTEMPTS],
    );
    for (const q of uploads) {
      try {
        await remote.upload(q.storage_path, q.local_uri ?? '');
      } catch (e) {
        if (e instanceof PhotoRemoteError && e.permanent) {
          result.failed++;
          await store.db.run('UPDATE photo_queue SET attempts = attempts + 1, last_error = ? WHERE id = ?', [e.message, q.id]);
          continue;
        }
        result.stoppedOffline = true;
        break;
      }
      // La photo a pu être supprimée pendant l'envoi : on ne recrée pas sa ligne.
      const still = await store.db.all<{ id: string }>('SELECT id FROM photo_queue WHERE id = ?', [q.id]);
      if (still.length === 0) {
        await store.db.run(`INSERT OR REPLACE INTO photo_queue (id, op, storage_path, created_at) VALUES (?, 'delete', ?, ?)`, [
          `del:${q.id}`,
          q.storage_path,
          nowIso(),
        ]);
        continue;
      }
      await store.save('memory_photos', [
        {
          id: q.id,
          memory_id: q.memory_id,
          storage_path: q.storage_path,
          size_bytes: q.size_bytes ?? 0,
          width: q.width,
          height: q.height,
          sort_order: q.sort_order ?? 0,
        },
      ]);
      await store.db.run('DELETE FROM photo_queue WHERE id = ?', [q.id]);
      result.uploaded++;
    }

    if (!result.stoppedOffline) {
      const deletions = await store.db.all<QueueRow>(`SELECT * FROM photo_queue WHERE op = 'delete' ORDER BY created_at`);
      if (deletions.length) {
        try {
          await remote.remove(deletions.map((d) => d.storage_path));
          for (const d of deletions) await store.db.run('DELETE FROM photo_queue WHERE id = ?', [d.id]);
          result.deleted = deletions.length;
        } catch {
          result.stoppedOffline = true;
        }
      }
    }
    if (result.failed) store.notify(['memory_photos']);
    return result;
  } finally {
    running.delete(store);
  }
}
