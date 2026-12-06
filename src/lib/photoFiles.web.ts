import * as ImagePicker from 'expo-image-picker';

import type { LocalPhoto } from '@/data/photos';

import { idbDelete, idbGet, idbKeys, idbSet } from './idb';
import { newId } from './id';
import { fitWithin, nextQuality, PHOTO_PICK_LIMIT, PHOTO_QUALITY_STEPS } from './photoMath';

// Version web : les photos compressées sont gardées dans IndexedDB (clé « photo:<id> »)
// jusqu'à leur envoi, et affichées via des URL d'objet.

const PREFIX = 'photo:';
const objectUrls = new Map<string, string>();

// Au démarrage, on prépare l'affichage des photos encore sur cet appareil.
if (typeof window !== 'undefined' && typeof indexedDB !== 'undefined') {
  idbKeys()
    .then(async (keys) => {
      for (const k of keys) {
        if (!k.startsWith(PREFIX)) continue;
        const blob = await idbGet<Blob>(k);
        if (blob) objectUrls.set(k.slice(PREFIX.length), URL.createObjectURL(blob));
      }
    })
    .catch(() => {});
}

export async function readLocalPhoto(localUri: string): Promise<Blob> {
  const id = localUri.replace(/^idb:photo:/, '');
  const blob = await idbGet<Blob>(PREFIX + id);
  if (!blob) throw new Error('Photo locale introuvable');
  return blob;
}

export function localPhotoUri(id: string): string | null {
  return objectUrls.get(id) ?? null;
}

export function deleteLocalPhoto(id: string): void {
  const url = objectUrls.get(id);
  if (url) URL.revokeObjectURL(url);
  objectUrls.delete(id);
  idbDelete(PREFIX + id).catch(() => {});
}

export function clearLocalPhotos(): void {
  for (const id of [...objectUrls.keys()]) deleteLocalPhoto(id);
  idbKeys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX)).map((k) => idbDelete(k))))
    .catch(() => {});
}

function loadImage(uri: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Impossible de lire cette image"));
    img.src = uri;
  });
}

function toJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Compression impossible'))), 'image/jpeg', quality),
  );
}

/** Même règles que sur le téléphone : 1280 px max, JPEG 75 %, puis 60 et 45 % au-delà de 300 Ko. */
export async function compressPhoto(uri: string, width: number, height: number): Promise<LocalPhoto> {
  const img = await loadImage(uri);
  const w0 = width || img.naturalWidth;
  const h0 = height || img.naturalHeight;
  const target = fitWithin(w0, h0) ?? { width: w0, height: h0 };
  const canvas = document.createElement('canvas');
  canvas.width = target.width;
  canvas.height = target.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Compression impossible');
  ctx.drawImage(img, 0, 0, target.width, target.height);
  let index = 0;
  let blob = await toJpeg(canvas, PHOTO_QUALITY_STEPS[0]);
  for (let q = nextQuality(index, blob.size); q !== null; q = nextQuality(index, blob.size)) {
    index++;
    blob = await toJpeg(canvas, q);
  }
  const id = newId();
  await idbSet(PREFIX + id, blob);
  objectUrls.set(id, URL.createObjectURL(blob));
  return { id, uri: `idb:photo:${id}`, width: target.width, height: target.height, size: blob.size };
}

export type PhotoSource = 'library' | 'camera';

export async function pickAndCompress(source: PhotoSource): Promise<LocalPhoto[]> {
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: PHOTO_PICK_LIMIT, quality: 1 });
  if (result.canceled) return [];
  const out: LocalPhoto[] = [];
  for (const a of result.assets) out.push(await compressPhoto(a.uri, a.width, a.height));
  return out;
}
