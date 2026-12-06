import { Storage } from 'expo-sqlite/kv-store';

import { supabase } from '@/lib/supabase';

import { PHOTO_BUCKET } from './photoRemote';

/** Liens signés valables 7 jours, renouvelés quand il reste moins d'un jour. */
const TTL_S = 7 * 24 * 3600;
const RENEW_MS = 24 * 3600 * 1000;
const KEY = 'kea.photoUrls';

interface Entry {
  url: string;
  exp: number;
}

let cache: Record<string, Entry> | null = null;
const inflight = new Map<string, Promise<void>>();
let batch: Set<string> = new Set();
let batchPromise: Promise<void> | null = null;

async function load(): Promise<Record<string, Entry>> {
  if (cache) return cache;
  try {
    const raw = await Storage.getItem(KEY);
    cache = raw ? (JSON.parse(raw) as Record<string, Entry>) : {};
  } catch {
    cache = {};
  }
  return cache;
}

async function flush(paths: string[]) {
  const c = await load();
  const { data, error } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(paths, TTL_S);
  if (error || !data) return;
  const exp = Date.now() + TTL_S * 1000;
  for (const d of data) if (d.path && d.signedUrl) c[d.path] = { url: d.signedUrl, exp };
  Storage.setItem(KEY, JSON.stringify(c)).catch(() => {});
}

/** Regroupe les demandes de la même frame en un seul appel au serveur. */
function request(path: string): Promise<void> {
  const existing = inflight.get(path);
  if (existing) return existing;
  batch.add(path);
  if (!batchPromise) {
    batchPromise = new Promise<void>((resolve) => {
      setTimeout(async () => {
        const paths = [...batch];
        batch = new Set();
        batchPromise = null;
        try {
          await flush(paths);
        } finally {
          paths.forEach((p) => inflight.delete(p));
          resolve();
        }
      }, 30);
    });
  }
  inflight.set(path, batchPromise);
  return batchPromise;
}

/**
 * Lien d'affichage d'une photo du bucket privé. Hors ligne, renvoie le dernier lien connu même expiré :
 * l'image est alors servie par le cache disque d'expo-image (clé = chemin de stockage).
 */
export async function signedPhotoUrl(path: string): Promise<string | null> {
  const c = await load();
  const hit = c[path];
  if (hit && hit.exp - Date.now() > RENEW_MS) return hit.url;
  await request(path);
  return c[path]?.url ?? hit?.url ?? null;
}

/** Oublie les liens (déconnexion). */
export function clearPhotoUrls(): void {
  cache = {};
  Storage.removeItem(KEY).catch(() => {});
}
