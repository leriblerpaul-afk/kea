import { Storage } from '@/lib/kv';

import { parseReminders, serializeReminders } from './reminders';

// Réglages propres à ce téléphone (non synchronisés).
const DEFAULTS_KEY = 'tandem.defaultReminders';
const ENABLED_KEY = 'tandem.notifications';

/** Rappels proposés pour un nouvel événement (1 h avant au départ). */
export function getDefaultReminders(): number[] {
  const v = Storage.getItemSync(DEFAULTS_KEY);
  return v === null ? [60] : parseReminders(v);
}

export function setDefaultReminders(list: number[]) {
  Storage.setItemSync(DEFAULTS_KEY, serializeReminders(list) ?? '');
}

export function notificationsEnabled(): boolean {
  return Storage.getItemSync(ENABLED_KEY) === '1';
}

export function setNotificationsEnabled(on: boolean) {
  Storage.setItemSync(ENABLED_KEY, on ? '1' : '0');
}

// Android : abonnement aux rappels envoyés par le serveur (« fcm:<jeton> »), ou null.
const SERVER_PUSH_KEY = 'tandem.serverPush';

export function getServerPush(): string | null {
  return Storage.getItemSync(SERVER_PUSH_KEY) || null;
}

export function setServerPush(endpoint: string | null) {
  Storage.setItemSync(SERVER_PUSH_KEY, endpoint ?? '');
}
