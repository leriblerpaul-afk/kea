/** Règles de compression des photos (sans dépendance native, donc testables). */

/** Plus grand côté après redimensionnement. */
export const PHOTO_MAX_SIDE = 1280;
/** Poids visé par photo. */
export const PHOTO_TARGET_BYTES = 300 * 1024;
/** Qualités JPEG essayées dans l'ordre tant que la photo dépasse la cible. */
export const PHOTO_QUALITY_STEPS = [0.75, 0.6, 0.45] as const;
/** Limite dure du bucket Supabase (voir schema.sql). */
export const PHOTO_HARD_LIMIT_BYTES = 1024 * 1024;
/** Nombre maximal de photos ajoutées d'un coup. */
export const PHOTO_PICK_LIMIT = 10;

/**
 * Dimensions cibles pour que le plus grand côté fasse au plus `max` pixels.
 * Renvoie null si l'image est déjà assez petite (pas d'agrandissement).
 */
export function fitWithin(width: number, height: number, max = PHOTO_MAX_SIDE): { width: number; height: number } | null {
  if (!width || !height || (width <= max && height <= max)) return null;
  const ratio = max / Math.max(width, height);
  return { width: Math.round(width * ratio), height: Math.round(height * ratio) };
}

/** Qualité suivante à essayer, ou null si on garde le résultat actuel. */
export function nextQuality(currentIndex: number, sizeBytes: number): number | null {
  if (sizeBytes <= PHOTO_TARGET_BYTES) return null;
  const next = PHOTO_QUALITY_STEPS[currentIndex + 1];
  return next ?? null;
}

/** Chemin dans le bucket : `<couple_id>/<memory_id>/<photo_id>.jpg` (exigé par les règles d'accès). */
export function photoStoragePath(coupleId: string, memoryId: string, photoId: string): string {
  return `${coupleId}/${memoryId}/${photoId}.jpg`;
}
