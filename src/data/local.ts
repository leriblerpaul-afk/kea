import type { SqlDb } from './sql';
import {
  columnsOf,
  createTableSql,
  fromSqlRow,
  TABLE_ORDER,
  TABLES,
  toSqlValue,
  type ColumnType,
  type Row,
  type TableName,
} from './tables';

export interface OutboxEntry {
  id: number;
  table_name: TableName;
  row_id: string;
  payload: string;
}

type Listener = (tables: Set<TableName>) => void;

const SCHEMA_VERSION = 1;

export function nowIso(): string {
  return new Date().toISOString();
}

/**
 * Base locale : copie des données du couple + file d'attente des modifications à envoyer (outbox).
 * L'interface lit toujours ici ; la synchro remplit et vide en arrière-plan.
 */
export class LocalStore {
  private listeners = new Set<Listener>();

  constructor(
    readonly db: SqlDb,
    private coupleId: string | null = null,
    private userId: string | null = null,
  ) {}

  setAccount(coupleId: string | null, userId: string | null) {
    this.coupleId = coupleId;
    this.userId = userId;
  }

  get couple(): string | null {
    return this.coupleId;
  }

  async migrate(): Promise<void> {
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY NOT NULL, value TEXT);
      CREATE TABLE IF NOT EXISTS outbox (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        table_name TEXT NOT NULL,
        row_id TEXT NOT NULL,
        payload TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS outbox_row_idx ON outbox (table_name, row_id);
      -- File locale des photos : envois de fichiers (op 'upload') et suppressions (op 'delete') à faire
      CREATE TABLE IF NOT EXISTS photo_queue (
        id TEXT PRIMARY KEY NOT NULL,
        op TEXT NOT NULL,
        memory_id TEXT,
        storage_path TEXT NOT NULL,
        local_uri TEXT,
        size_bytes INTEGER,
        width INTEGER,
        height INTEGER,
        sort_order INTEGER,
        created_at TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        last_error TEXT
      );
    `);
    for (const t of TABLE_ORDER) {
      await this.db.exec(createTableSql(t));
      // Colonnes ajoutées par une version plus récente de l'app (ex. events.reminders)
      const existing = new Set((await this.db.all<{ name: string }>(`PRAGMA table_info(${t})`)).map((c) => c.name));
      for (const [name, type] of Object.entries(TABLES[t])) {
        if (!existing.has(name)) await this.db.exec(`ALTER TABLE ${t} ADD COLUMN ${name} ${type === 'text' ? 'TEXT' : 'INTEGER'}`);
      }
    }
    await this.db.exec(`
      CREATE INDEX IF NOT EXISTS events_start_idx ON events (start_at);
      CREATE INDEX IF NOT EXISTS events_batch_idx ON events (batch_id);
      CREATE INDEX IF NOT EXISTS events_wish_idx ON events (wish_id);
      CREATE INDEX IF NOT EXISTS photos_memory_idx ON memory_photos (memory_id);
    `);
    await this.setMeta('schema_version', String(SCHEMA_VERSION));
  }

  // ---------- notifications ----------

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify(tables: Iterable<TableName>) {
    const set = new Set(tables);
    if (set.size === 0) return;
    for (const l of this.listeners) l(set);
  }

  // ---------- méta (dernière synchro…) ----------

  async getMeta(key: string): Promise<string | null> {
    const rows = await this.db.all<{ value: string | null }>('SELECT value FROM meta WHERE key = ?', [key]);
    return rows[0]?.value ?? null;
  }

  async setMeta(key: string, value: string | null): Promise<void> {
    await this.db.run('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [
      key,
      value,
    ]);
  }

  // ---------- lecture ----------

  async query<N extends TableName>(table: N, where = '1 = 1', params: (string | number | null)[] = [], orderBy?: string) {
    const sql = `SELECT * FROM ${table} WHERE deleted_at IS NULL AND (${where})${orderBy ? ` ORDER BY ${orderBy}` : ''}`;
    const raw = await this.db.all<Record<string, unknown>>(sql, params);
    return raw.map((r) => fromSqlRow(table, r));
  }

  async get<N extends TableName>(table: N, id: string): Promise<Row<N> | null> {
    const raw = await this.db.all<Record<string, unknown>>(`SELECT * FROM ${table} WHERE id = ?`, [id]);
    return raw[0] ? fromSqlRow(table, raw[0]) : null;
  }

  // ---------- écriture locale + file d'attente ----------

  private async writeRow(table: TableName, row: Record<string, unknown>) {
    const cols = columnsOf(table);
    const types = TABLES[table] as Record<string, ColumnType>;
    const values = cols.map((c) => toSqlValue(types[c], row[c]));
    const placeholders = cols.map(() => '?').join(', ');
    const updates = cols.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join(', ');
    await this.db.run(
      `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders}) ON CONFLICT(id) DO UPDATE SET ${updates}`,
      values,
    );
  }

  /**
   * Crée ou modifie des lignes : écrites tout de suite en local, puis mises en file pour Supabase.
   * Les champs absents d'une ligne existante sont conservés.
   */
  async save<N extends TableName>(table: N, rows: (Partial<Row<N>> & { id: string })[]): Promise<Row<N>[]> {
    if (!this.coupleId) throw new Error('Aucun espace couple actif');
    const now = nowIso();
    const saved: Row<N>[] = [];
    await this.db.transaction(async () => {
      for (const patch of rows) {
        const existing = await this.get(table, patch.id);
        const merged: Record<string, unknown> = {
          ...(existing ?? { created_at: now, created_by: this.userId, deleted_at: null }),
          ...patch,
          couple_id: this.coupleId,
          updated_at: now,
        };
        await this.writeRow(table, merged);
        await this.db.run('INSERT INTO outbox (table_name, row_id, payload, created_at) VALUES (?, ?, ?, ?)', [
          table,
          patch.id,
          JSON.stringify(merged),
          now,
        ]);
        saved.push(fromSqlRow(table, merged));
      }
    });
    this.notify([table]);
    return saved;
  }

  /** Suppression logique (synchronisée), réversible côté serveur. */
  async remove(table: TableName, ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const now = nowIso();
    await this.save(
      table,
      ids.map((id) => ({ id, deleted_at: now }) as never),
    );
  }

  // ---------- utilisé par la synchro ----------

  async outbox(limit = 500): Promise<OutboxEntry[]> {
    return this.db.all<OutboxEntry>('SELECT id, table_name, row_id, payload FROM outbox ORDER BY id LIMIT ?', [limit]);
  }

  async pendingCount(): Promise<number> {
    const r = await this.db.all<{ n: number }>('SELECT COUNT(DISTINCT table_name || row_id) AS n FROM outbox');
    return Number(r[0]?.n ?? 0);
  }

  async clearOutbox(ids: number[]): Promise<void> {
    if (ids.length === 0) return;
    await this.db.run(`DELETE FROM outbox WHERE id IN (${ids.map(() => '?').join(', ')})`, ids);
  }

  async hasPending(table: TableName, rowId: string): Promise<boolean> {
    const r = await this.db.all('SELECT 1 FROM outbox WHERE table_name = ? AND row_id = ? LIMIT 1', [table, rowId]);
    return r.length > 0;
  }

  /**
   * Applique des lignes venues du serveur. Une ligne modifiée localement et pas encore envoyée
   * est ignorée : la version locale partira au prochain envoi.
   * Renvoie le nombre de lignes appliquées.
   */
  async applyRemote(table: TableName, rows: Record<string, unknown>[], opts: { force?: boolean } = {}): Promise<number> {
    let applied = 0;
    await this.db.transaction(async () => {
      for (const row of rows) {
        if (typeof row.id !== 'string') continue;
        if (!opts.force && (await this.hasPending(table, row.id))) continue;
        await this.writeRow(table, row);
        applied++;
      }
    });
    if (applied > 0) this.notify([table]);
    return applied;
  }

  /** Efface toutes les données locales (déconnexion ou changement d'espace). */
  async reset(): Promise<void> {
    await this.db.transaction(async () => {
      for (const t of TABLE_ORDER) await this.db.run(`DELETE FROM ${t}`);
      await this.db.run('DELETE FROM outbox');
      await this.db.run('DELETE FROM photo_queue');
      await this.db.run('DELETE FROM meta WHERE key <> ?', ['schema_version']);
    });
    this.notify(TABLE_ORDER);
  }
}

/** Regroupe la file : une entrée par ligne, à la position de sa 1re modification, avec son dernier contenu. */
export function coalesceOutbox(entries: OutboxEntry[]): { table: TableName; rowId: string; payload: Record<string, unknown>; ids: number[] }[] {
  const byKey = new Map<string, { table: TableName; rowId: string; payload: Record<string, unknown>; ids: number[] }>();
  for (const e of entries) {
    const key = `${e.table_name}:${e.row_id}`;
    const payload = JSON.parse(e.payload) as Record<string, unknown>;
    const prev = byKey.get(key);
    if (prev) {
      prev.payload = payload;
      prev.ids.push(e.id);
    } else {
      byKey.set(key, { table: e.table_name, rowId: e.row_id, payload, ids: [e.id] });
    }
  }
  return [...byKey.values()];
}
