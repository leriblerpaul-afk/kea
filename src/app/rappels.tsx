import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { ReminderPicker } from '@/components/ReminderPicker';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SubScreen } from '@/components/ui/SubScreen';
import { Text } from '@/components/ui/Text';
import { useData } from '@/data/DataProvider';
import {
  disableNotifications,
  enableNotifications,
  notificationStatus,
  requestExactAlarms,
  sendTestNotification,
  syncReminders,
  type NotificationStatus,
} from '@/lib/notifications';
import { getDefaultReminders, setDefaultReminders } from '@/lib/reminderPrefs';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { useColors } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/themes';

/** Rappels : activation sur ce téléphone, rappels proposés par défaut, essai. */
export default function RappelsScreen() {
  const c = useColors();
  const { store } = useData();
  const { session, profile } = useAuth();
  const [status, setStatus] = useState<NotificationStatus | null>(null);
  const [defaults, setDefaults] = useState<number[]>(() => getDefaultReminders());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [serverReady, setServerReady] = useState<boolean | null>(null);

  const refresh = () => notificationStatus().then(setStatus).catch(() => setStatus({ supported: false, enabled: false }));
  useEffect(() => {
    refresh();
    // La colonne « reminders » existe-t-elle côté Supabase ? (script SQL de docs/RAPPELS.md)
    supabase
      .from('events')
      .select('reminders')
      .limit(1)
      .then(({ error }) => setServerReady(!error || !/reminders/.test(error.message)));
  }, []);

  async function toggle() {
    if (!session || !profile?.couple_id) return;
    setBusy(true);
    setMessage(null);
    try {
      if (status?.enabled) {
        await disableNotifications();
        setMessage({ ok: true, text: 'Rappels désactivés sur ce téléphone.' });
      } else {
        const res = await enableNotifications({ coupleId: profile.couple_id, userId: session.user.id });
        setMessage({ ok: res.ok, text: res.ok ? 'Rappels activés sur ce téléphone.' : (res.message ?? 'Activation impossible.') });
        if (res.ok) await syncReminders(store, session.user.id);
      }
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
      refresh();
    }
  }

  async function test() {
    setBusy(true);
    try {
      const res = await sendTestNotification();
      setMessage({ ok: res.ok, text: res.message ?? '' });
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  const how =
    Platform.OS === 'web'
      ? "Les rappels sont envoyés par le serveur, même app fermée. Sur iPhone, ouvre toujours Tandem depuis l'icône de l'écran d'accueil."
      : status?.server
        ? "Les rappels sont envoyés par le serveur, à l'heure, même app fermée et même pour un événement que l'autre vient d'ajouter."
        : 'Les rappels sont programmés sur ce téléphone : ils sonnent même app fermée et sans réseau.';

  return (
    <SubScreen title="Rappels">
      {serverReady === false ? (
        <Card style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center', borderColor: c.danger, borderWidth: 1 }}>
          <Icon name="close" color={c.danger} />
          <Text style={{ flex: 1 }}>Supabase n'est pas encore à jour : lancez le script SQL de docs/RAPPELS.md. En attendant, les rappels restent sur ce téléphone.</Text>
        </Card>
      ) : null}

      <Card style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Icon name="bell" color={status?.enabled ? c.success : c.textMuted} />
          <Text variant="label" style={{ flex: 1 }}>
            {status === null ? '…' : status.enabled ? 'Activés sur ce téléphone' : 'Désactivés sur ce téléphone'}
          </Text>
        </View>
        <Text tone="muted">{status?.supported === false && status.reason ? status.reason : how}</Text>
        {status?.supported !== false ? (
          <Button title={status?.enabled ? 'Désactiver les rappels' : 'Activer les rappels'} kind={status?.enabled ? 'secondary' : 'primary'} onPress={toggle} loading={busy} />
        ) : null}
        {status?.enabled ? <Button title="Envoyer une notification d'essai" kind="ghost" onPress={test} disabled={busy} /> : null}
        {status?.enabled && !status.server && status.exact === false ? (
          <Button title="Rappels à la minute près (Alarmes et rappels)" kind="ghost" onPress={() => requestExactAlarms().then(refresh)} />
        ) : null}
        {message ? (
          <Text variant="caption" tone={message.ok ? 'muted' : 'danger'}>
            {message.text}
          </Text>
        ) : null}
      </Card>

      <Card style={{ gap: spacing.md }}>
        <Text variant="label">Rappels proposés pour un nouvel événement</Text>
        <ReminderPicker
          value={defaults}
          onChange={(v) => {
            setDefaults(v);
            setDefaultReminders(v);
          }}
        />
        <Text variant="caption" tone="muted">
          Modifiables pour chaque événement. Un événement commun prévient vos deux téléphones, un événement perso seulement le sien.
        </Text>
      </Card>
    </SubScreen>
  );
}
