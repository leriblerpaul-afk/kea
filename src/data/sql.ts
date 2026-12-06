/** Petite interface SQL commune à expo-sqlite (app) et node:sqlite (tests). */
export type SqlParam = string | number | null;

export interface SqlDb {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: SqlParam[]): Promise<void>;
  all<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T[]>;
  transaction(fn: () => Promise<void>): Promise<void>;
}
