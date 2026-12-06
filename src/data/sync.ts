import { coalesceOutbox, type LocalStore } from './local';
import { TABLE_ORDER, toRemoteRow, type TableName } from './tables';

export interface RemoteError {
  code?: string;
  message: string;
}

/** Ce dont la synchro a besoin côté serveur (Supabase dans l'app, faux serveur dans les tests). */
export interface Remote {
  upsert(table: TableName, rows: Record<string, unknown>[]): Promise<{ data: Record<string, unknown>[] | null; error: RemoteError | null }>;
  /** Lignes modifiées depuis `since` inclus (ISO), triées par updated_at, au plus `limit`. */
  changedSince(
    table: TableName,
    coupleId: string,
    since: string | null,
    limit: number,
  ): Promise<{ data: Record<string, unknown>[] | null; error: RemoteError | null }>;
}

export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error';

export interface SyncState {
  status: SyncStatus;
  pending: number;
  lastSyncedAt: string | null;
  lastError: string | null;
}

const PAGE = 500;
/** Marge de relecture : couvre les transactions validées dans le désordre côté serveur. */
const OVERLAP_MS = 2 * 60 * 1000;

/** Erreur définitive (règle de sécurité, contrainte) : réessayer ne servirait à rien. */
export function isPermanentError(err: RemoteError): boolean {
  if (!err.code) return false;
  return /^(23|22|42)/.test(err.code) || err.code === 'PGRST204';
}

export function isNetworkError(err: unknown): boolean {
  const msg = err && typeof err === 'object' && 'message' in err ? String((err as { message: unknown }).message) : String(err);
  return /network|fetch|timeout|offline|abort/i.test(msg);
}

function shiftIso(iso: string, ms: number): string {
  return new Date(new Date(iso).getTime() - ms).toISOString();
}

/**
 * Moteur de synchro : envoie la file d'attente puis récupère les changements du serveur.
 * « Dernière écriture gagnante » ligne par ligne ; une modification locale non envoyée n'est jamais écrasée.
 */
export class SyncEngine {
  private running: Promise<void> | null = null;
  private again = false;
  private listeners = new Set<(s: SyncState) => void>();
  state: SyncState = { status: 'idle', pending: 0, lastSyncedAt: null, lastError: null };
  /**
   * Colonnes que le serveur ne connaît pas encore (schéma Supabase pas mis à jour) :
   * on les retire de l'envoi au lieu de rejeter toute la ligne.
   */
  missingColumns = new Map<TableName, Set<string>>();
  /** Lignes rejetées définitivement (journal pour le débogage). */
  rejected: { table: TableName; rowId: string; error: string }[] = [];

  constructor(
    private local: LocalStore,
    private remote: Remote,
  ) {}

  onChange(fn: (s: SyncState) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private set(patch: Partial<SyncState>) {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l(this.state);
  }

  /** Lance une synchro ; si une est déjà en cours, en relance une juste après. */
  sync(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = (async () => {
      do {
        this.again = false;
        await this.runOnce();
      } while (this.again);
    })().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async runOnce() {
    const coupleId = this.local.couple;
    if (!coupleId) return;
    this.set({ status: 'syncing' });
    try {
      await this.push();
      await this.pull(coupleId);
      const pending = await this.local.pendingCount();
      const now = new Date().toISOString();
      await this.local.setMeta('last_synced_at', now);
      this.set({ status: 'idle', pending, lastSyncedAt: now, lastError: null });
    } catch (e) {
      const pending = await this.local.pendingCount().catch(() => this.state.pending);
      const message = e instanceof Error ? e.message : String(e);
      this.set({ status: isNetworkError(e) ? 'offline' : 'error', pending, lastError: message });
    }
  }

  /** Envoie la file d'attente, table par table dans l'ordre d'arrivée (respecte les clés étrangères). */
  async push(): Promise<void> {
    for (;;) {
      const entries = await this.local.outbox();
      if (entries.length === 0) return;
      const groups = coalesceOutbox(entries);
      // Découpe en paquets consécutifs d'une même table pour garder l'ordre.
      let i = 0;
      while (i < groups.length) {
        const table = groups[i].table;
        const batch = [];
        while (i < groups.length && groups[i].table === table) batch.push(groups[i++]);
        const { data, error } = await this.upsert(table, batch.map((g) => g.payload));
        if (error) {
          if (!isPermanentError(error)) throw new Error(error.message);
          // Une ligne refusée ne doit pas bloquer les autres : on réessaie une par une.
          for (const g of batch) {
            const single = await this.upsert(table, [g.payload]);
            if (single.error && !isPermanentError(single.error)) throw new Error(single.error.message);
            if (single.error) this.rejected.push({ table, rowId: g.rowId, error: single.error.message });
            await this.local.clearOutbox(g.ids);
            if (single.data) await this.local.applyRemote(table, single.data);
          }
        } else {
          await this.local.clearOutbox(batch.flatMap((g) => g.ids));
          if (data) await this.local.applyRemote(table, data);
        }
      }
    }
  }

  /** Envoi d'un paquet, en retirant les colonnes inconnues du serveur (erreur PGRST204). */
  private async upsert(table: TableName, payloads: Record<string, unknown>[]) {
    for (let attempt = 0; ; attempt++) {
      const missing = this.missingColumns.get(table);
      const rows = payloads.map((p) => {
        const r = toRemoteRow(table, p);
        if (missing) for (const c of missing) delete r[c];
        return r;
      });
      const res = await this.remote.upsert(table, rows);
      const column = res.error?.code === 'PGRST204' ? /'([a-z_]+)' column/.exec(res.error.message ?? '')?.[1] : undefined;
      if (!column || attempt > 5 || column === 'id' || column === 'couple_id') return res;
      if (!missing) this.missingColumns.set(table, new Set([column]));
      else missing.add(column);
    }
  }

  /** Récupère ce qui a changé sur le serveur depuis la dernière fois, table par table. */
  async pull(coupleId: string): Promise<void> {
    for (const table of TABLE_ORDER) {
      const key = `pulled_at:${table}`;
      let cursor = await this.local.getMeta(key);
      let since = cursor ? shiftIso(cursor, OVERLAP_MS) : null;
      for (;;) {
        const { data, error } = await this.remote.changedSince(table, coupleId, since, PAGE);
        if (error) throw new Error(error.message);
        const rows = data ?? [];
        if (rows.length > 0) {
          await this.local.applyRemote(table, rows);
          const last = rows[rows.length - 1].updated_at as string;
          if (!cursor || last > cursor) cursor = last;
        }
        if (rows.length < PAGE) break;
        const next = rows[rows.length - 1].updated_at as string;
        if (next === since) break; // page entière au même instant : on évite de boucler
        since = next;
      }
      if (cursor) await this.local.setMeta(key, cursor);
    }
  }

  /** Change reçu en temps réel (Supabase Realtime). */
  async applyRealtime(table: TableName, row: Record<string, unknown>): Promise<void> {
    await this.local.applyRemote(table, [row]);
  }

  async refreshPending(): Promise<void> {
    const pending = await this.local.pendingCount();
    const lastSyncedAt = this.state.lastSyncedAt ?? (await this.local.getMeta('last_synced_at'));
    this.set({ pending, lastSyncedAt });
  }
}
