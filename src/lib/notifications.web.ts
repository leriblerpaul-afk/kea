import type { LocalStore } from '@/data/local';
import { supabase } from '@/lib/supabase';

import { notificationsEnabled, setNotificationsEnabled } from './reminderPrefs';

/**
 * Rappels sur la version web (iPhone) : Safari ne sait pas programmer une notification
 * à l'avance. Le téléphone s'abonne donc au Web Push et c'est le serveur Supabase
 * (fonction send-reminders, lancée toutes les 5 minutes) qui envoie chaque rappel.
 * iPhone : iOS 16.4 minimum, et seulement depuis l'icône de l'écran d'accueil.
 */

export interface NotificationStatus {
  supported: boolean;
  enabled: boolean;
  exact?: boolean;
  reason?: string;
}

type Win = Window & { navigator: Navigator & { standalone?: boolean } };

function isStandalone(): boolean {
  const w = window as Win;
  return w.navigator.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true;
}

function isIos(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent);
}

function unsupportedReason(): string | null {
  if (typeof window === 'undefined') return 'Indisponible';
  if (isIos() && !isStandalone()) return "Ouvre Tandem depuis l'icône de l'écran d'accueil (pas depuis Safari) pour activer les rappels.";
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return isIos() ? 'Mets ton iPhone à jour (iOS 16.4 minimum) pour recevoir les rappels.' : 'Ce navigateur ne gère pas les notifications.';
  }
  return null;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

export async function notificationStatus(): Promise<NotificationStatus> {
  const reason = unsupportedReason();
  if (reason) return { supported: false, enabled: false, reason };
  const sub = await currentSubscription().catch(() => null);
  return { supported: true, enabled: notificationsEnabled() && Notification.permission === 'granted' && !!sub, exact: true };
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Active les rappels (à appeler depuis un appui : Safari l'exige). */
export async function enableNotifications(ids: { coupleId: string; userId: string }): Promise<{ ok: boolean; message?: string }> {
  const reason = unsupportedReason();
  if (reason) return { ok: false, message: reason };
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return { ok: false, message: 'Notifications refusées. Réglages iPhone › Notifications › Tandem pour les autoriser.' };

  // La fonction crée ses clés au premier appel et (re)programme son lancement chaque minute.
  const setup = await supabase.functions.invoke('send-reminders', { body: { setup: true } });
  let key = (setup.data as { publicKey?: string } | null)?.publicKey ?? null;
  if (!key) key = (await supabase.rpc('vapid_public_key')).data ?? null;
  if (setup.error && !key) return { ok: false, message: "Le serveur de rappels n'est pas encore installé (docs/RAPPELS.md, étape 1)." };
  if (!key) return { ok: false, message: "Le serveur de rappels n'a pas pu créer ses clés (journal : Supabase › Edge Functions › send-reminders)." };

  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (sub) {
    const current = sub.options.applicationServerKey;
    const same = current && btoa(String.fromCharCode(...new Uint8Array(current))).replace(/=+$/, '') === String(key).replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
    if (!same) {
      await sub.unsubscribe().catch(() => {});
      sub = null;
    }
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ToBytes(String(key)) });

  const json = sub.toJSON() as { endpoint: string; keys?: { p256dh?: string; auth?: string } };
  const { error } = await supabase.from('push_subscriptions').upsert(
    { endpoint: json.endpoint, p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '', user_id: ids.userId, couple_id: ids.coupleId, user_agent: navigator.userAgent.slice(0, 200) },
    { onConflict: 'endpoint' },
  );
  if (error) return { ok: false, message: `Enregistrement impossible : ${error.message}` };
  setNotificationsEnabled(true);
  return { ok: true };
}

export async function disableNotifications(): Promise<void> {
  setNotificationsEnabled(false);
  const sub = await currentSubscription().catch(() => null);
  if (!sub) return;
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe().catch(() => {});
}

export async function requestExactAlarms(): Promise<boolean> {
  return true;
}

/** Sur le web, l'abonnement se fait à l'activation (Web Push) : rien de plus ici. */
export async function registerServerPush(_ids: { coupleId: string; userId: string }): Promise<boolean> {
  return true;
}

/** Rien à programmer sur le téléphone : le serveur lit les événements dans Supabase. */
export async function syncReminders(_store: LocalStore, _meId: string | null): Promise<void> {}

/** Notification d'essai envoyée par le serveur (vérifie toute la chaîne). */
export async function sendTestNotification(): Promise<{ ok: boolean; message?: string }> {
  const sub = await currentSubscription().catch(() => null);
  if (!sub) return { ok: false, message: "Active d'abord les rappels." };
  const { error } = await supabase.functions.invoke('send-reminders', { body: { test: sub.endpoint } });
  if (error) return { ok: false, message: "Le serveur de rappels ne répond pas (voir docs/RAPPELS.md)." };
  return { ok: true, message: 'Une notification arrive dans quelques secondes. Tu peux fermer l’app pour tester.' };
}

export function onReminderOpened(_open: (url: string) => void): () => void {
  return () => {}; // le service worker ouvre directement la bonne page
}
