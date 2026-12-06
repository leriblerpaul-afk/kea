import { readLocalPhoto } from '@/lib/photoFiles';
import { supabase } from '@/lib/supabase';

import { PhotoRemoteError, type PhotoRemote } from './photos';

export const PHOTO_BUCKET = 'photos';

/** Refus définitifs : fichier trop lourd, mauvais format, chemin interdit. */
function isPermanent(status: number | undefined): boolean {
  return status === 400 || status === 403 || status === 413 || status === 415;
}

function wrap(error: unknown): PhotoRemoteError {
  const e = error as { message?: string; status?: number };
  return new PhotoRemoteError(e?.message ?? String(error), isPermanent(e?.status));
}

/** Stockage Supabase réel (bucket privé « photos »). */
export const supabasePhotoRemote: PhotoRemote = {
  async upload(storagePath, localUri) {
    let bytes: Uint8Array | Blob;
    try {
      bytes = await readLocalPhoto(localUri);
    } catch {
      throw new PhotoRemoteError('Fichier local introuvable', true);
    }
    const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(storagePath, bytes, { contentType: 'image/jpeg', upsert: true });
    if (error) throw wrap(error);
  },
  async remove(paths) {
    const { error } = await supabase.storage.from(PHOTO_BUCKET).remove(paths);
    if (error) throw wrap(error);
  },
};
