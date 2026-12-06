/**
 * Description des tables synchronisées. Une seule source pour :
 * la création de la base SQLite locale, la conversion des lignes et la synchro.
 */

export type ColumnType = 'text' | 'int' | 'bool';

const COMMON = {
  id: 'text',
  couple_id: 'text',
  created_by: 'text',
  created_at: 'text',
  updated_at: 'text',
  deleted_at: 'text',
} as const satisfies Record<string, ColumnType>;

export const TABLES = {
  event_categories: { ...COMMON, name: 'text', color: 'text', sort_order: 'int', is_default: 'bool' },
  shift_templates: {
    ...COMMON,
    name: 'text',
    start_time: 'text',
    end_time: 'text',
    color: 'text',
    sort_order: 'int',
  },
  wish_categories: { ...COMMON, name: 'text', emoji: 'text', sort_order: 'int' },
  wishes: {
    ...COMMON,
    category_id: 'text',
    title: 'text',
    description: 'text',
    location: 'text',
    budget: 'int',
    is_favorite: 'bool',
    status: 'text',
    done_on: 'text',
  },
  events: {
    ...COMMON,
    title: 'text',
    notes: 'text',
    start_at: 'text',
    end_at: 'text',
    all_day: 'bool',
    category_id: 'text',
    visibility: 'text',
    owner_id: 'text',
    shift_template_id: 'text',
    batch_id: 'text',
    wish_id: 'text',
    reminders: 'text', // minutes avant le début, « 60,1440 » (src/lib/reminders.ts)
  },
  memories: { ...COMMON, wish_id: 'text', notes: 'text', happened_on: 'text' },
  memory_photos: {
    ...COMMON,
    memory_id: 'text',
    storage_path: 'text',
    size_bytes: 'int',
    width: 'int',
    height: 'int',
    sort_order: 'int',
  },
} as const satisfies Record<string, Record<string, ColumnType>>;

export type TableName = keyof typeof TABLES;

/** Ordre de synchro : les tables référencées d'abord (clés étrangères). */
export const TABLE_ORDER: TableName[] = [
  'event_categories',
  'shift_templates',
  'wish_categories',
  'wishes',
  'events',
  'memories',
  'memory_photos',
];

type TsType<T extends ColumnType> = T extends 'bool' ? boolean : T extends 'int' ? number | null : string | null;
export type Row<N extends TableName> = Omit<{ [K in keyof (typeof TABLES)[N]]: TsType<(typeof TABLES)[N][K] & ColumnType> }, 'id' | 'couple_id'> & {
  id: string;
  couple_id: string;
};

// Types pratiques pour l'interface
export type EventCategory = Row<'event_categories'> & { name: string; color: string };
export type ShiftTemplate = Row<'shift_templates'> & { name: string; start_time: string; end_time: string; color: string };
export type WishCategory = Row<'wish_categories'> & { name: string; emoji: string };
export type Wish = Row<'wishes'> & { title: string; status: 'todo' | 'done' };
export type CalendarEvent = Row<'events'> & { title: string; start_at: string; end_at: string; visibility: 'shared' | 'personal' };
export type Memory = Row<'memories'> & { happened_on: string };
export type MemoryPhoto = Row<'memory_photos'> & { memory_id: string; storage_path: string };

export function columnsOf(table: TableName): string[] {
  return Object.keys(TABLES[table]);
}

/** SQL de création d'une table locale (types SQLite). */
export function createTableSql(table: TableName): string {
  const cols = Object.entries(TABLES[table]).map(([name, type]) => {
    const sqlType = type === 'text' ? 'TEXT' : 'INTEGER';
    return name === 'id' ? `id TEXT PRIMARY KEY NOT NULL` : `${name} ${sqlType}`;
  });
  return `CREATE TABLE IF NOT EXISTS ${table} (${cols.join(', ')});`;
}

/** Valeur prête pour SQLite (booléens en 0/1). */
export function toSqlValue(type: ColumnType, value: unknown): string | number | null {
  if (value === undefined || value === null) return type === 'bool' ? 0 : null;
  if (type === 'bool') return value ? 1 : 0;
  if (type === 'int') return typeof value === 'number' ? value : Number(value);
  return String(value);
}

/** Ligne lue dans SQLite → objet typé (0/1 → booléens). */
export function fromSqlRow<N extends TableName>(table: N, raw: Record<string, unknown>): Row<N> {
  const out: Record<string, unknown> = {};
  for (const [name, type] of Object.entries(TABLES[table])) {
    const v = raw[name];
    out[name] = type === 'bool' ? v === 1 || v === true : v ?? null;
  }
  return out as Row<N>;
}

/** Ne garde que les colonnes connues (pour l'envoi à Supabase), avec des types JSON propres. */
export function toRemoteRow(table: TableName, row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [name, type] of Object.entries(TABLES[table])) {
    if (name === 'updated_at') continue; // fixé par le serveur
    const v = row[name];
    if (v === undefined) continue;
    out[name] = type === 'bool' ? !!v : v;
  }
  return out;
}
