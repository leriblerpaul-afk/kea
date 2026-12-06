import { openDatabaseAsync } from 'expo-sqlite';

import type { SqlDb, SqlParam } from './sql';

/** Base SQLite du téléphone. */
export async function openExpoDb(name = 'kea.db'): Promise<SqlDb> {
  const db = await openDatabaseAsync(name);
  await db.execAsync('PRAGMA journal_mode = WAL;');
  return {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params: SqlParam[] = []) => {
      await db.runAsync(sql, params);
    },
    all: <T,>(sql: string, params: SqlParam[] = []) => db.getAllAsync<T>(sql, params),
    transaction: (fn) => db.withTransactionAsync(fn),
  };
}
