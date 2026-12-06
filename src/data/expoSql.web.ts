import type { Database, SqlJsStatic } from 'sql.js';

import { idbGet, idbSet, requestPersistentStorage } from '@/lib/idb';

import type { SqlDb, SqlParam } from './sql';

type InitSqlJs = (config: { locateFile: (file: string) => string }) => Promise<SqlJsStatic>;
const win = () => window as unknown as { initSqlJs?: InitSqlJs };

/** Charge sql.js (SQLite compilé en WebAssembly) depuis /sqljs, copié dans le dossier public. */
function loadSqlJs(): Promise<SqlJsStatic> {
  return new Promise((resolve, reject) => {
    const ready = () => win().initSqlJs!({ locateFile: (f) => `/sqljs/${f}` }).then(resolve, reject);
    if (win().initSqlJs) return ready();
    const s = document.createElement('script');
    s.src = '/sqljs/sql-wasm.js';
    s.async = true;
    s.onload = ready;
    s.onerror = () => reject(new Error('Impossible de charger la base locale'));
    document.head.appendChild(s);
  });
}

/**
 * Base locale du navigateur : le même SQLite que sur le téléphone (sql.js), en mémoire,
 * enregistrée dans IndexedDB après chaque écriture. Ce n'est qu'un miroir de Supabase
 * plus la file des modifications pas encore envoyées.
 */
export async function openExpoDb(name = 'kea.db'): Promise<SqlDb> {
  requestPersistentStorage();
  const SQL = await loadSqlJs();
  const key = `db:${name}`;
  const saved = await idbGet<Uint8Array>(key).catch(() => undefined);
  let db: Database;
  try {
    db = saved ? new SQL.Database(saved) : new SQL.Database();
  } catch {
    // Copie illisible : on repart d'une base vide, la synchro la reremplit depuis Supabase.
    db = new SQL.Database();
  }

  let inTransaction = false;
  let saving: Promise<void> = Promise.resolve();
  let txLock: Promise<void> = Promise.resolve();

  const persist = () => {
    saving = saving.then(() => idbSet(key, db.export()).catch(() => {}));
    return saving;
  };
  const afterWrite = async () => {
    if (!inTransaction) await persist();
  };

  const all = <T,>(sql: string, params: SqlParam[] = []): T[] => {
    const stmt = db.prepare(sql);
    try {
      stmt.bind(params);
      const rows: T[] = [];
      while (stmt.step()) rows.push(stmt.getAsObject() as T);
      return rows;
    } finally {
      stmt.free();
    }
  };

  // En quittant la page ou en passant en arrière-plan : dernier enregistrement.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') persist();
  });

  return {
    exec: async (sql) => {
      db.exec(sql);
      await afterWrite();
    },
    run: async (sql, params: SqlParam[] = []) => {
      db.run(sql, params);
      await afterWrite();
    },
    all: async <T,>(sql: string, params: SqlParam[] = []) => all<T>(sql, params),
    transaction: (fn) => {
      const run = async () => {
        db.exec('BEGIN');
        inTransaction = true;
        try {
          await fn();
          db.exec('COMMIT');
        } catch (e) {
          db.exec('ROLLBACK');
          throw e;
        } finally {
          inTransaction = false;
        }
        await persist();
      };
      const next = txLock.then(run, run);
      txLock = next.catch(() => {});
      return next;
    },
  };
}
