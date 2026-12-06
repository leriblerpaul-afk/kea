import type { RealtimeChannel } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase';

import type { Remote } from './sync';
import { TABLE_ORDER, type TableName } from './tables';

/** Accès serveur réel pour la synchro. */
export const supabaseRemote: Remote = {
  async upsert(table, rows) {
    const { data, error } = await supabase.from(table).upsert(rows, { onConflict: 'id' }).select();
    return { data: (data as Record<string, unknown>[] | null) ?? null, error: error ? { code: error.code, message: error.message } : null };
  },
  async changedSince(table, coupleId, since, limit) {
    let q = supabase.from(table).select('*').eq('couple_id', coupleId).order('updated_at', { ascending: true }).limit(limit);
    if (since) q = q.gte('updated_at', since);
    const { data, error } = await q;
    return { data: (data as Record<string, unknown>[] | null) ?? null, error: error ? { code: error.code, message: error.message } : null };
  },
};

/**
 * Écoute en direct les changements de l'espace (l'autre téléphone).
 * Renvoie une fonction pour arrêter l'écoute.
 */
export function subscribeRealtime(
  coupleId: string,
  onRow: (table: TableName, row: Record<string, unknown>) => void,
  onStatus?: (connected: boolean) => void,
): () => void {
  let channel: RealtimeChannel = supabase.channel(`couple:${coupleId}`);
  for (const table of TABLE_ORDER) {
    channel = channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table, filter: `couple_id=eq.${coupleId}` },
      (payload) => {
        const row = payload.new as Record<string, unknown> | undefined;
        if (row && typeof row.id === 'string') onRow(table, row);
      },
    );
  }
  channel.subscribe((status) => onStatus?.(status === 'SUBSCRIBED'));
  return () => {
    supabase.removeChannel(channel).catch(() => {});
  };
}
