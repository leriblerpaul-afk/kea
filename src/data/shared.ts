import { openExpoDb } from './expoSql';
import { LocalStore } from './local';
import { supabaseRemote } from './supabaseRemote';
import { SyncEngine } from './sync';

export interface LocalData {
  store: LocalStore;
  engine: SyncEngine;
}

let opening: Promise<LocalData> | null = null;

/**
 * Base locale et moteur de synchro, ouverts une seule fois pour toute l'app.
 * Partagés entre l'interface et la synchro en arrière-plan (pas deux connexions concurrentes).
 */
export function openLocalData(): Promise<LocalData> {
  opening ??= (async () => {
    const db = await openExpoDb();
    const store = new LocalStore(db);
    await store.migrate();
    return { store, engine: new SyncEngine(store, supabaseRemote) };
  })();
  opening.catch(() => {
    opening = null;
  });
  return opening;
}
