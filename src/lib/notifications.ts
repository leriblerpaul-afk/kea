import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import type { LocalStore } from '@/data/local';
import type { CalendarEvent } from '@/data/tables';

import { notificationsEnabled, setNotificationsEnabled } from './reminderPrefs';
import { upcomingReminders } from './reminders';

/**
 * Rappels sur Android : programmés sur le téléphone (alarme système), ils sonnent même
 * app fermée et sans réseau, et survivent au redémarrage. Reprogrammés à chaque
 * changement d'événement (y compris ceux reçus de l'autre téléphone).
 * Version web (iPhone) : notifications.web.ts, envoyées par le serveur.
 */

const CHANNEL = 'rappels';
let handlerSet = false;

function setup() {
  if (handlerSet) return;
  handlerSet = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
  if (Platform.OS === 'android') {
    Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Rappels du calendrier',
      importance: AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 150, 250],
    }).catch(() => {});
  }
}

export interface NotificationStatus {
  supported: boolean;
  enabled: boolean;
  /** Android 12+ : alarmes exactes autorisées (sinon le rappel peut avoir quelques minutes de retard). */
  exact?: boolean;
  reason?: string;
}

export async function notificationStatus(): Promise<NotificationStatus> {
  setup();
  const perm = await Notifications.getPermissionsAsync();
  const exact = Platform.OS === 'android' ? (await Notifications.getExactAlarmPermissionsAsync().catch(() => ({ granted: true }))).granted : true;
  return { supported: true, enabled: notificationsEnabled() && perm.granted, exact };
}

/** Active les rappels sur ce téléphone (demande l'autorisation). */
export async function enableNotifications(_ids: { coupleId: string; userId: string }): Promise<{ ok: boolean; message?: string }> {
  setup();
  const perm = await Notifications.requestPermissionsAsync();
  if (!perm.granted) return { ok: false, message: 'Autorise les notifications pour Tandem dans les réglages Android.' };
  setNotificationsEnabled(true);
  return { ok: true };
}

export async function disableNotifications(): Promise<void> {
  setNotificationsEnabled(false);
  await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
}

/** Ouvre le réglage Android « Alarmes et rappels » pour des rappels à la minute près. */
export async function requestExactAlarms(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  return (await Notifications.requestExactAlarmPermissionsAsync().catch(() => ({ granted: false }))).granted;
}

let scheduling: Promise<void> | null = null;
let again = false;

/** Reprogramme tous les rappels à venir (appelé après chaque changement d'événements). */
export function syncReminders(store: LocalStore, meId: string | null): Promise<void> {
  if (scheduling) {
    again = true;
    return scheduling;
  }
  scheduling = (async () => {
    try {
      do {
        again = false;
        await reschedule(store, meId);
      } while (again);
    } finally {
      scheduling = null;
    }
  })();
  return scheduling;
}

async function reschedule(store: LocalStore, meId: string | null) {
  setup();
  if (!notificationsEnabled()) return;
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return;
  const now = new Date();
  const horizon = new Date(now.getTime() + 36 * 86_400_000);
  const events = (await store.query('events', 'reminders IS NOT NULL AND start_at >= ? AND start_at <= ?', [
    new Date(now.getTime() - 86_400_000).toISOString(),
    horizon.toISOString(),
  ])) as CalendarEvent[];
  const wanted = upcomingReminders(events, { meId, now });

  // Ne touche qu'aux différences : évite de tout annuler / reprogrammer à chaque synchro.
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const signature = (r: { key: string; at: Date; title: string; body: string }) => `${r.key}|${r.at.getTime()}|${r.title}|${r.body}`;
  const wantedBySig = new Map(wanted.map((r) => [signature(r), r]));
  const keep = new Set<string>();
  for (const n of scheduled) {
    const sig = (n.content.data as { sig?: string } | undefined)?.sig;
    if (sig && wantedBySig.has(sig) && !keep.has(sig)) keep.add(sig);
    else await Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => {});
  }
  for (const [sig, r] of wantedBySig) {
    if (keep.has(sig)) continue;
    await Notifications.scheduleNotificationAsync({
      content: { title: r.title, body: r.body, data: { sig, eventId: r.eventId, url: `/evenement?id=${r.eventId}` }, sound: true },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: CHANNEL },
    }).catch(() => {});
  }
}

/** Notification d'essai dans 5 secondes. */
export async function sendTestNotification(): Promise<{ ok: boolean; message?: string }> {
  setup();
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return { ok: false, message: "Les notifications ne sont pas autorisées." };
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Tandem', body: 'Les rappels fonctionnent sur ce téléphone 🎉', sound: true },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 5, channelId: CHANNEL },
  });
  return { ok: true, message: 'Une notification arrive dans 5 secondes.' };
}

/** Ouvre l'événement quand on touche un rappel. */
export function onReminderOpened(open: (url: string) => void): () => void {
  setup();
  const sub = Notifications.addNotificationResponseReceivedListener((r) => {
    const url = (r.notification.request.content.data as { url?: string } | undefined)?.url;
    if (url) open(url);
  });
  return () => sub.remove();
}
