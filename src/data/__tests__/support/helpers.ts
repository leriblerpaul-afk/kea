// Outils de test : SQLite de Node (même moteur que sur le téléphone) et faux serveur Supabase.
import type { SqlDb, SqlParam } from '../../sql';
import type { Remote, RemoteError } from '../../sync';
import type { TableName } from '../../tables';

interface NodeStatement {
  run(...params: SqlParam[]): unknown;
  all(...params: SqlParam[]): unknown[];
}
interface NodeDatabase {
  exec(sql: string): void;
  prepare(sql: string): NodeStatement;
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DatabaseSync } = require('node:sqlite') as { DatabaseSync: new (path: string) => NodeDatabase };

export function memoryDb(): SqlDb {
  const db = new DatabaseSync(':memory:');
  return {
    exec: async (sql) => {
      db.exec(sql);
    },
    run: async (sql, params: SqlParam[] = []) => {
      db.prepare(sql).run(...params);
    },
    all: async <T,>(sql: string, params: SqlParam[] = []) => db.prepare(sql).all(...params) as T[],
    transaction: async (fn) => {
      db.exec('BEGIN');
      try {
        await fn();
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
  };
}

/** Faux serveur : updated_at donné par « l'horloge serveur », rejets et coupures simulables. */
export class FakeServer {
  tables = new Map<TableName, Map<string, Record<string, unknown>>>();
  private clock = Date.parse('2026-12-01T10:00:00Z');
  offline = false;
  /** Rejette les lignes dont le titre vaut cette valeur (simule une contrainte SQL). */
  rejectTitle: string | null = null;
  /** Colonnes absentes du schéma serveur (simule un schema.sql pas encore relancé). */
  unknownColumns = new Map<TableName, string[]>();

  tick(): string {
    this.clock += 1000;
    return new Date(this.clock).toISOString();
  }

  table(name: TableName) {
    if (!this.tables.has(name)) this.tables.set(name, new Map());
    return this.tables.get(name)!;
  }

  remote(): Remote {
    const offlineError: RemoteError = { message: 'TypeError: Network request failed' };
    return {
      upsert: async (table, rows) => {
        if (this.offline) return { data: null, error: offlineError };
        const unknown = (this.unknownColumns.get(table) ?? []).find((c) => rows.some((r) => c in r));
        if (unknown) return { data: null, error: { code: 'PGRST204', message: `Could not find the '${unknown}' column of '${table}' in the schema cache` } };
        if (rows.some((r) => r.title === this.rejectTitle)) {
          return { data: null, error: { code: '23514', message: 'violates check constraint' } };
        }
        const now = this.tick();
        const out = rows.map((r) => {
          const prev = this.table(table).get(r.id as string);
          const row = { ...prev, ...r, updated_at: now, created_at: prev?.created_at ?? now };
          this.table(table).set(r.id as string, row);
          return { ...row };
        });
        return { data: out, error: null };
      },
      changedSince: async (table, coupleId, since, limit) => {
        if (this.offline) return { data: null, error: offlineError };
        const rows = [...this.table(table).values()]
          .filter((r) => r.couple_id === coupleId && (!since || (r.updated_at as string) >= since))
          .sort((a, b) => String(a.updated_at).localeCompare(String(b.updated_at)))
          .slice(0, limit);
        return { data: rows.map((r) => ({ ...r })), error: null };
      },
    };
  }
}
