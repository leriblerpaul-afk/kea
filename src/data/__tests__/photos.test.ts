import { fitWithin, nextQuality, PHOTO_TARGET_BYTES, photoStoragePath } from '@/lib/photoMath';

import { LocalStore } from '../local';
import { deletePhoto, galleryPhotos, pendingPhotoCount, photosOf, PhotoRemoteError, processPhotoQueue, queuePhotos, type PhotoRemote } from '../photos';
import { memoryDb } from './support/helpers';

class FakeStorage implements PhotoRemote {
  files = new Set<string>();
  offline = false;
  tooBig = new Set<string>();
  async upload(path: string) {
    if (this.offline) throw new Error('Network request failed');
    if ([...this.tooBig].some((id) => path.includes(id))) throw new PhotoRemoteError('Payload too large', true);
    this.files.add(path);
  }
  async remove(paths: string[]) {
    if (this.offline) throw new Error('Network request failed');
    paths.forEach((p) => this.files.delete(p));
  }
}

const photo = (id: string) => ({ id, uri: `file:///doc/photos/${id}.jpg`, width: 1280, height: 960, size: 210_000 });

async function setup() {
  const s = new LocalStore(memoryDb(), 'couple-1', 'me');
  await s.migrate();
  await s.save('wishes', [{ id: 'w1', title: 'Lac de Vouglans', status: 'done', done_on: '2026-07-14' }]);
  await s.save('memories', [{ id: 'm1', wish_id: 'w1', happened_on: '2026-07-14' }]);
  await s.clearOutbox((await s.outbox()).map((e) => e.id));
  return s;
}

describe('compression', () => {
  it('ramène le plus grand côté à 1280 px sans agrandir', () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1280, height: 960 });
    expect(fitWithin(3000, 4000)).toEqual({ width: 960, height: 1280 });
    expect(fitWithin(800, 600)).toBeNull();
  });
  it('baisse la qualité tant que la photo dépasse 300 Ko', () => {
    expect(nextQuality(0, PHOTO_TARGET_BYTES)).toBeNull();
    expect(nextQuality(0, 450_000)).toBe(0.6);
    expect(nextQuality(1, 450_000)).toBe(0.45);
    expect(nextQuality(2, 450_000)).toBeNull();
  });
  it('range chaque photo dans le dossier du couple', () => {
    expect(photoStoragePath('c', 'm', 'p')).toBe('c/m/p.jpg');
  });
});

describe('file des photos', () => {
  it('affiche tout de suite les photos, puis les envoie avant de créer leurs lignes', async () => {
    const s = await setup();
    await queuePhotos(s, 'm1', [photo('p1'), photo('p2')]);
    let items = await photosOf(s, 'm1');
    expect(items.map((p) => [p.id, p.pending, p.sort_order])).toEqual([
      ['p1', true, 0],
      ['p2', true, 1],
    ]);
    expect(await s.pendingCount()).toBe(0); // rien dans la synchro tant que le fichier n'est pas en ligne

    const storage = new FakeStorage();
    const r = await processPhotoQueue(s, storage);
    expect(r).toMatchObject({ uploaded: 2, stoppedOffline: false });
    expect([...storage.files]).toEqual(['couple-1/m1/p1.jpg', 'couple-1/m1/p2.jpg']);
    items = await photosOf(s, 'm1');
    expect(items.every((p) => !p.pending)).toBe(true);
    expect(await s.get('memory_photos', 'p1')).toMatchObject({ memory_id: 'm1', size_bytes: 210_000, width: 1280 });
    expect(await s.pendingCount()).toBe(2);
    expect(await pendingPhotoCount(s)).toBe(0);
  });

  it('hors ligne : garde la file et réessaie plus tard', async () => {
    const s = await setup();
    await queuePhotos(s, 'm1', [photo('p1')]);
    const storage = new FakeStorage();
    storage.offline = true;
    expect(await processPhotoQueue(s, storage)).toMatchObject({ uploaded: 0, stoppedOffline: true });
    expect(await pendingPhotoCount(s)).toBe(1);
    storage.offline = false;
    expect(await processPhotoQueue(s, storage)).toMatchObject({ uploaded: 1 });
    expect(await pendingPhotoCount(s)).toBe(0);
  });

  it('un refus définitif ne bloque pas les autres photos', async () => {
    const s = await setup();
    await queuePhotos(s, 'm1', [photo('bad'), photo('ok')]);
    const storage = new FakeStorage();
    storage.tooBig.add('bad');
    for (let i = 0; i < 4; i++) await processPhotoQueue(s, storage);
    const items = await photosOf(s, 'm1');
    expect(items.find((p) => p.id === 'bad')).toMatchObject({ pending: true, failed: true });
    expect(items.find((p) => p.id === 'ok')).toMatchObject({ pending: false });
  });

  it('les nouvelles photos se placent après les existantes', async () => {
    const s = await setup();
    await queuePhotos(s, 'm1', [photo('p1')]);
    await processPhotoQueue(s, new FakeStorage());
    await queuePhotos(s, 'm1', [photo('p2')]);
    expect((await photosOf(s, 'm1')).map((p) => p.sort_order)).toEqual([0, 1]);
  });

  it('supprimer : oublie une photo en attente, efface le fichier d’une photo en ligne', async () => {
    const s = await setup();
    const storage = new FakeStorage();
    await queuePhotos(s, 'm1', [photo('p1'), photo('p2')]);
    await deletePhoto(s, { id: 'p2', storage_path: 'couple-1/m1/p2.jpg', pending: true });
    await processPhotoQueue(s, storage);
    expect([...storage.files]).toEqual(['couple-1/m1/p1.jpg']);

    await deletePhoto(s, { id: 'p1', storage_path: 'couple-1/m1/p1.jpg', pending: false });
    expect(await photosOf(s, 'm1')).toEqual([]);
    expect((await s.get('memory_photos', 'p1'))!.deleted_at).toBeTruthy();
    await processPhotoQueue(s, storage);
    expect(storage.files.size).toBe(0);
  });

  it('la galerie masque les souvenirs des envies remises à faire', async () => {
    const s = await setup();
    await queuePhotos(s, 'm1', [photo('p1')]);
    expect((await galleryPhotos(s)).map((p) => [p.id, p.wish_title])).toEqual([['p1', 'Lac de Vouglans']]);
    await s.save('wishes', [{ id: 'w1', status: 'todo' }]);
    expect(await galleryPhotos(s)).toEqual([]);
  });
});
