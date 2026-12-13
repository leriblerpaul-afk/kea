import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Switch, View } from 'react-native';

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
import { getMedEnabled, getMedFollow, MED_TIMES, setMedEnabled, setMedFollow } from '@/lib/meds';
import { getDefaultReminders, setDefaultReminders } from '@/lib/reminderPrefs';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { useColors } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/themes';

/** « 05:30 » → « 5 h 30 », « 07:00 » → « 7 h ». */
const hour = (t: string) => {
  const [h, m] = t.split(':');
  return `${Number(h)} h${m === '00' ? '' : ` ${m}`}`;
};

/** Rappels : activation sur ce téléphone, rappels proposés par défaut, essai. */
export default function RappelsScreen() {
  const c = useColors();
  const { store } = useData();
  const { session, profile, partner } = useAuth();
  const partnerName = partner?.display_name || 'ta moitié';
  const [status, setStatus] = useState<NotificationStatus | null>(null);
  const [defaults, setDefaults] = useState<number[]>(() => getDefaultReminders());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [serverReady, setServerReady] = useState<boolean | null>(null);
  const [med, setMed] = useState<boolean | null | undefined>(undefined); // null : script SQL à lancer
  const [medError, setMedError] = useState<string | null>(null);
  const [follow, setFollow] = useState<boolean | null | undefined>(undefined);

  const refresh = () =>
    notificationStatus()
      .then(setStatus)
      .catch(() => setStatus({ supported: false, enabled: false }));
  useEffect(() => {
    refresh();
    // La colonne « reminders » existe-t-elle côté Supabase ? (script SQL de docs/RAPPELS.md)
    supabase
      .from('events')
      .select('reminders')
      .limit(1)
      .then(({ error }) => setServerReady(!error || !/reminders/.test(error.message)));
  }, []);
  useEffect(() => {
    if (session) getMedEnabled(session.user.id).then(setMed, () => setMed(null));
    if (session) getMedFollow(session.user.id).then(setFollow, () => setFollow(null));
  }, [session]);

  async function toggleFollow(next: boolean) {
    if (!session || !profile?.couple_id) return;
    setFollow(next);
    setMedError(null);
    try {
      await setMedFollow(session.user.id, profile.couple_id, next);
    } catch (e) {
      setFollow(!next);
      setMedError(e instanceof Error ? e.message : String(e));
    }
  }

  async function toggleMed(next: boolean) {
    if (!session || !profile?.couple_id) return;
    setMed(next);
    setMedError(null);
    try {
      await setMedEnabled(session.user.id, profile.couple_id, next);
    } catch (e) {
      setMed(!next);
      setMedError(e instanceof Error ? e.message : String(e));
    }
  }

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
          <Text style={{ flex: 1 }}>
            Supabase n'est pas encore à jour : lancez le script SQL de docs/RAPPELS.md. En attendant, les rappels restent sur ce téléphone.
          </Text>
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
          <Button
            title={status?.enabled ? 'Désactiver les rappels' : 'Activer les rappels'}
            kind={status?.enabled ? 'secondary' : 'primary'}
            onPress={toggle}
            loading={busy}
          />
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

      <Card style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text style={{ fontSize: 20 }}>💊</Text>
          <Text variant="label" style={{ flex: 1 }}>
            Rappels de médicaments
          </Text>
          <Switch
            value={!!med}
            onValueChange={toggleMed}
            disabled={med === null || med === undefined}
            trackColor={{ true: c.primary, false: c.border }}
            accessibilityLabel="Rappels de médicaments"
          />
        </View>
        <Text tone="muted">
          Pour toi seulement (l'autre voit tes prises, sans pouvoir y répondre). Deux prises par jour, à des heures qui suivent ton créneau du jour
          dans le calendrier. Sans réponse, la notification revient toutes les 15 min (2 h au plus).
        </Text>
        <View style={{ gap: 6 }}>
          {MED_TIMES.map((m) => (
            <View key={m.shift} style={{ flexDirection: 'row' }}>
              <Text style={{ flex: 1 }}>{m.label}</Text>
              <Text tone="muted">
                {hour(m.times[0])} et {hour(m.times[1])}
              </Text>
            </View>
          ))}
        </View>
        {partner ? (
          <View style={{ gap: spacing.xs, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: c.border }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Text variant="label" style={{ flex: 1 }}>
                Soutien : prévenu des prises de {partnerName}
              </Text>
              <Switch
                value={!!follow}
                onValueChange={toggleFollow}
                disabled={follow === null || follow === undefined}
                trackColor={{ true: c.primary, false: c.border }}
                accessibilityLabel={`Être prévenu des prises de ${partnerName}`}
              />
            </View>
            <Text variant="caption" tone="muted">
              Une notification à l'heure de chacune de ses prises, sans relance. Tu vois si elle est prise, sans pouvoir répondre à sa place.
            </Text>
            {follow === null && med !== null ? (
              <Text variant="caption" tone="danger">
                Supabase n'est pas encore à jour : relancez le script SQL.
              </Text>
            ) : null}
          </View>
        ) : null}
        {(med || follow) && !status?.enabled ? (
          <Text variant="caption" tone="danger">
            Active aussi les rappels ci-dessus, sinon ce téléphone ne recevra rien.
          </Text>
        ) : null}
        {med === null ? (
          <Text variant="caption" tone="danger">
            Supabase n'est pas encore à jour : lancez la section 11 du script SQL (docs/RAPPELS.md).
          </Text>
        ) : null}
        {medError ? (
          <Text variant="caption" tone="danger">
            {medError}
          </Text>
        ) : null}
        <Button title="Voir les prises" kind="ghost" onPress={() => router.push('/medicament')} />
      </Card>
    </SubScreen>
  );
}
