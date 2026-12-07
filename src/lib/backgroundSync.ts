import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';

import { openLocalData } from '@/data/shared';
import { supabase } from '@/lib/supabase';

import { syncReminders } from './notifications';
import { notificationsEnabled } from './reminderPrefs';

/**
 * Synchro en arrière-plan (Android, toutes les 15 min environ, même app fermée) :
 * récupère les événements créés par l'autre et programme leurs rappels sur ce téléphone.
 */
export const BACKGROUND_SYNC = 'tandem-background-sync';

/** Une passe : synchro puis reprogrammation des rappels. Renvoie false si rien n'a pu être fait. */
export async function runBackgroundSync(): Promise<boolean> {
  if (!notificationsEnabled()) return true;
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) return true;
  const { store, engine } = await openLocalData();
  if (!store.couple) {
    const coupleId = await store.getMeta('couple_id');
    if (!coupleId) return true;
    store.setAccount(coupleId, userId);
  }
  await engine.sync();
  await syncReminders(store, userId);
  return engine.state.status === 'idle';
}

// Doit être défini au chargement du module (l'app peut être réveillée sans interface).
TaskManager.defineTask(BACKGROUND_SYNC, async () => {
  try {
    return (await runBackgroundSync()) ? BackgroundTask.BackgroundTaskResult.Success : BackgroundTask.BackgroundTaskResult.Failed;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

/** Active la tâche périodique (sans effet si elle l'est déjà). */
export async function startBackgroundSync(): Promise<void> {
  const status = await BackgroundTask.getStatusAsync().catch(() => null);
  if (status !== BackgroundTask.BackgroundTaskStatus.Available) return;
  if (await TaskManager.isTaskRegisteredAsync(BACKGROUND_SYNC).catch(() => false)) return;
  await BackgroundTask.registerTaskAsync(BACKGROUND_SYNC, { minimumInterval: 15 }).catch(() => {});
}
