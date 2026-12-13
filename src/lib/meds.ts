/**
 * Rappels de médicaments : deux prises par jour, à des heures qui suivent le créneau
 * de travail du jour. Le serveur (send-reminders) crée les prises et envoie les
 * notifications ; l'app lit les prises et enregistre « pris » / « pas pris ».
 * Garder MED_TIMES en phase avec supabase/functions/send-reminders/index.ts.
 */
import { supabase } from '@/lib/supabase';

export type Shift = 'matin' | 'journee' | 'soir' | 'nuit' | 'repos';
export type DoseStatus = 'pending' | 'taken' | 'skipped' | 'missed';

export const MED_TIMES: { shift: Shift; label: string; times: [string, string] }[] = [
  { shift: 'matin', label: 'Matin', times: ['05:30', '20:00'] },
  { shift: 'journee', label: 'Journée', times: ['07:00', '21:00'] },
  { shift: 'soir', label: 'Soir', times: ['08:00', '21:30'] },
  { shift: 'nuit', label: 'Nuit', times: ['07:00', '20:00'] },
  { shift: 'repos', label: 'Sans créneau', times: ['07:00', '21:00'] },
];

export interface Dose {
  id: string;
  user_id: string;
  day: string;
  slot: 1 | 2;
  shift: Shift;
  due_at: string;
  status: DoseStatus;
  answered_at: string | null;
}

const COLUMNS = 'id, user_id, day, slot, shift, due_at, status, answered_at';

/** null : section 11 du script SQL pas encore lancée. */
export async function getMedEnabled(userId: string): Promise<boolean | null> {
  const { data, error } = await supabase.from('med_settings').select('enabled').eq('user_id', userId).maybeSingle();
  if (error) return null;
  return data?.enabled ?? false;
}

export async function setMedEnabled(userId: string, coupleId: string, enabled: boolean): Promise<void> {
  const { error } = await supabase.from('med_settings').upsert({ user_id: userId, couple_id: coupleId, enabled }, { onConflict: 'user_id' });
  if (error) throw new Error(error.message);
}

/** Soutien : être prévenu des prises de l'autre (lecture seule). null : script SQL à relancer. */
export async function getMedFollow(userId: string): Promise<boolean | null> {
  const { data, error } = await supabase.from('med_settings').select('follow').eq('user_id', userId).maybeSingle();
  if (error) return null;
  return data?.follow ?? false;
}

export async function setMedFollow(userId: string, coupleId: string, follow: boolean): Promise<void> {
  const { error } = await supabase.from('med_settings').upsert({ user_id: userId, couple_id: coupleId, follow }, { onConflict: 'user_id' });
  if (error) throw new Error(error.message);
}

/** Efface toutes ses propres prises (pas celles de l'autre). */
export async function clearMyDoses(): Promise<void> {
  const { error } = await supabase.rpc('clear_my_med_doses');
  if (error) throw new Error(error.message);
}

export async function getDose(id: string): Promise<Dose | null> {
  const { data } = await supabase.from('med_doses').select(COLUMNS).eq('id', id).maybeSingle();
  return (data as Dose | null) ?? null;
}

/** La prise en attente la plus récente de cette personne (moins de 24 h). */
export async function pendingDose(userId: string): Promise<Dose | null> {
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const { data } = await supabase
    .from('med_doses')
    .select(COLUMNS)
    .eq('user_id', userId)
    .eq('status', 'pending')
    .gte('due_at', since)
    .order('due_at', { ascending: false })
    .limit(1);
  return ((data ?? [])[0] as Dose | undefined) ?? null;
}

/** Dernière prise de cette personne (moins de 16 h), quel que soit son état. */
export async function latestDose(userId: string): Promise<Dose | null> {
  const since = new Date(Date.now() - 16 * 3600_000).toISOString();
  const { data } = await supabase
    .from('med_doses')
    .select(COLUMNS)
    .eq('user_id', userId)
    .gte('due_at', since)
    .order('due_at', { ascending: false })
    .limit(1);
  return ((data ?? [])[0] as Dose | undefined) ?? null;
}

export async function recentDoses(userId: string, days = 7): Promise<Dose[]> {
  const since = new Date(Date.now() - days * 24 * 3600_000).toISOString();
  const { data } = await supabase.from('med_doses').select(COLUMNS).eq('user_id', userId).gte('due_at', since).order('due_at', { ascending: false });
  return (data ?? []) as Dose[];
}

export async function answerDose(id: string, taken: boolean): Promise<void> {
  const { error } = await supabase.rpc('answer_med_dose', { dose_id: id, taken });
  if (error) throw new Error(error.message);
}

export function doseLabel(d: Pick<Dose, 'slot' | 'due_at'>): string {
  const at = new Date(d.due_at);
  const time = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
  return `Prise ${d.slot === 1 ? 'du matin' : 'du soir'} · ${time}`;
}

export const STATUS_LABEL: Record<DoseStatus, string> = {
  pending: 'En attente',
  taken: 'Pris',
  skipped: 'Pas pris',
  missed: 'Sans réponse',
};
