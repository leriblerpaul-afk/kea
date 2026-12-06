// Mini-accès à IndexedDB (web uniquement) : base locale et photos en attente d'envoi.
const DB_NAME = 'kea';
const STORES = ['files'] as const;
type StoreName = (typeof STORES)[number];

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        for (const s of STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function tx<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode);
        const req = fn(t.objectStore(store));
        t.oncomplete = () => resolve(req.result);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      }),
  );
}

export const idbGet = <T>(key: string) => tx<T | undefined>('files', 'readonly', (s) => s.get(key) as IDBRequest<T | undefined>);
export const idbSet = (key: string, value: unknown) => tx('files', 'readwrite', (s) => s.put(value, key)).then(() => undefined);
export const idbDelete = (key: string) => tx('files', 'readwrite', (s) => s.delete(key)).then(() => undefined);
export const idbKeys = () => tx<IDBValidKey[]>('files', 'readonly', (s) => s.getAllKeys()).then((k) => k.map(String));

/** Demande au navigateur de ne pas effacer les données de l'app (Safari l'accorde aux apps sur l'écran d'accueil). */
export function requestPersistentStorage(): void {
  try {
    navigator.storage?.persist?.().catch(() => {});
  } catch {
    // non disponible
  }
}
