import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import type { LocalPhoto } from '@/data/photos';

import { newId } from './id';
import { fitWithin, nextQuality, PHOTO_PICK_LIMIT, PHOTO_QUALITY_STEPS } from './photoMath';

/** Dossier durable de l'app où sont gardées les photos compressées (envoi différé + affichage hors ligne). */
function photoDir(): Directory {
  const dir = new Directory(Paths.document, 'photos');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

function localFile(id: string): File {
  return new File(photoDir(), `${id}.jpg`);
}

/** Contenu d'une photo locale, pour l'envoi au stockage. */
export async function readLocalPhoto(localUri: string): Promise<Uint8Array> {
  const file = new File(localUri);
  if (!file.exists) throw new Error('Fichier local introuvable');
  return file.bytes();
}

/** URI locale d'une photo si elle est sur ce téléphone. */
export function localPhotoUri(id: string): string | null {
  try {
    const f = localFile(id);
    return f.exists ? f.uri : null;
  } catch {
    return null;
  }
}

export function deleteLocalPhoto(id: string): void {
  try {
    const f = localFile(id);
    if (f.exists) f.delete();
  } catch {
    // déjà absente
  }
}

/** Efface toutes les photos locales (déconnexion, changement d'espace). */
export function clearLocalPhotos(): void {
  try {
    const dir = new Directory(Paths.document, 'photos');
    if (dir.exists) dir.delete();
  } catch {
    // rien à faire
  }
}

/**
 * Compresse une photo : 1280 px max, JPEG 75 %, puis 60 % et 45 % si elle dépasse encore 300 Ko.
 * Le résultat est rangé dans le dossier des photos de l'app.
 */
export async function compressPhoto(uri: string, width: number, height: number): Promise<LocalPhoto> {
  const ctx = ImageManipulator.manipulate(uri);
  const target = fitWithin(width, height);
  if (target) ctx.resize(target);
  const image = await ctx.renderAsync();
  let index = 0;
  let saved = await image.saveAsync({ compress: PHOTO_QUALITY_STEPS[0], format: SaveFormat.JPEG });
  let size = new File(saved.uri).size;
  for (let q = nextQuality(index, size); q !== null; q = nextQuality(index, size)) {
    index++;
    new File(saved.uri).delete();
    saved = await image.saveAsync({ compress: q, format: SaveFormat.JPEG });
    size = new File(saved.uri).size;
  }
  const id = newId();
  const dest = localFile(id);
  new File(saved.uri).move(dest);
  return { id, uri: dest.uri, width: saved.width, height: saved.height, size };
}

export type PhotoSource = 'library' | 'camera';

/** Ouvre la galerie (choix multiple) ou l'appareil photo, puis compresse. Renvoie [] si annulé. */
export async function pickAndCompress(source: PhotoSource): Promise<LocalPhoto[]> {
  let result: ImagePicker.ImagePickerResult;
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error("L'accès à l'appareil photo a été refusé. Autorisez-le dans les réglages du téléphone.");
    result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
  } else {
    result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: PHOTO_PICK_LIMIT,
      orderedSelection: true,
      quality: 1,
    });
  }
  if (result.canceled) return [];
  const out: LocalPhoto[] = [];
  for (const a of result.assets) out.push(await compressPhoto(a.uri, a.width, a.height));
  return out;
}
