import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';

import { Icon } from '@/components/Icon';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SubScreen } from '@/components/ui/SubScreen';
import { Text } from '@/components/ui/Text';
import { celebrate } from '@/lib/celebrate';
import { Alert } from '@/lib/alert';
import { answerDose, clearMyDoses, doseLabel, getDose, latestDose, pendingDose, recentDoses, STATUS_LABEL, type Dose } from '@/lib/meds';
import { useAuth } from '@/providers/AuthProvider';
import { useColors } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/themes';

const dayLabel = (d: Dose) => new Date(d.due_at).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

interface Loaded {
  dose: Dose | null;
  mine: Dose[];
  theirs: Dose[];
}

/**
 * Prises de médicaments : « Pris » / « Pas pris » pour ses propres prises (ouvert depuis la
 * notification ou le bandeau), et suivi en lecture seule des prises de l'autre.
 */
export default function MedicamentScreen() {
  const c = useColors();
  const { session, partner } = useAuth();
  const me = session?.user.id ?? '';
  const partnerName = partner?.display_name || 'Ma moitié';
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [data, setData] = useState<Loaded | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchAll = useCallback(async (): Promise<Loaded> => {
    const [mine, theirs] = await Promise.all([recentDoses(me), partner ? recentDoses(partner.id) : Promise.resolve([])]);
    let dose = id ? await getDose(id) : await pendingDose(me);
    // Rien à valider pour soi : on montre la dernière prise de l'autre (lecture seule).
    if (!dose && !id && partner) dose = await latestDose(partner.id);
    return { dose, mine, theirs };
  }, [id, me, partner]);

  useEffect(() => {
    fetchAll().then(setData, () => setData({ dose: null, mine: [], theirs: [] }));
  }, [fetchAll]);

  const dose = data?.dose ?? null;
  const readOnly = !!dose && dose.user_id !== me;

  async function answer(taken: boolean) {
    if (!dose || readOnly) return;
    setBusy(true);
    setError(null);
    try {
      await answerDose(dose.id, taken);
      if (taken) celebrate();
      setData(await fetchAll());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const tone = (s: Dose['status']) => (s === 'taken' ? c.success : s === 'pending' ? c.primary : c.danger);
  const open = !readOnly && !!dose && (dose.status === 'pending' || dose.status === 'missed');

  const history = (title: string, list: Dose[]) =>
    list.length > 0 ? (
      <Card style={{ gap: spacing.sm }}>
        <Text variant="label">{title}</Text>
        {list.map((d) => (
          <View key={d.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tone(d.status) }} />
            <Text style={{ flex: 1 }} numberOfLines={1}>
              {new Date(d.due_at).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' })} · {doseLabel(d).replace('Prise ', '')}
            </Text>
            <Text variant="caption" style={{ color: tone(d.status) }}>
              {STATUS_LABEL[d.status]}
            </Text>
          </View>
        ))}
      </Card>
    ) : null;

  return (
    <SubScreen title="Médicaments">
      {data === undefined ? (
        <Text tone="muted">…</Text>
      ) : dose === null ? (
        <Card style={{ gap: spacing.sm }}>
          <Text variant="label">Aucune prise en attente</Text>
          <Text tone="muted">Tout est à jour. La prochaine notification arrivera à l'heure prévue.</Text>
        </Card>
      ) : (
        <Animated.View entering={ZoomIn.springify().damping(16)}>
          <Card style={{ gap: spacing.lg, alignItems: 'center', paddingVertical: spacing.xl }}>
            <Text style={{ fontSize: 48 }}>💊</Text>
            <View style={{ alignItems: 'center', gap: spacing.xs }}>
              {readOnly ? (
                <Text variant="label" tone="muted" center>
                  {partnerName}
                </Text>
              ) : null}
              <Text variant="heading" center>
                {doseLabel(dose)}
              </Text>
              <Text tone="muted" center>
                {dayLabel(dose)}
              </Text>
            </View>
            {open ? (
              <View style={{ alignSelf: 'stretch', gap: spacing.sm }}>
                {dose.status === 'missed' ? (
                  <Text tone="danger" center>
                    Pas de réponse à l'heure prévue : tu peux encore répondre.
                  </Text>
                ) : null}
                <Button title="✅  Pris" onPress={() => answer(true)} loading={busy} />
                <Button title="Pas pris" kind="secondary" onPress={() => answer(false)} disabled={busy} />
              </View>
            ) : (
              <Animated.View entering={FadeIn} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                {dose.status === 'pending' ? null : <Icon name={dose.status === 'taken' ? 'check' : 'close'} color={tone(dose.status)} />}
                <Text variant="subheading" style={{ color: tone(dose.status) }}>
                  {STATUS_LABEL[dose.status]}
                </Text>
              </Animated.View>
            )}
            {error ? (
              <Text variant="caption" tone="danger" center>
                {error}
              </Text>
            ) : null}
          </Card>
        </Animated.View>
      )}

      {history('Mes prises · 7 derniers jours', data?.mine ?? [])}
      {(data?.mine.length ?? 0) > 0 ? (
        <Button
          title="Effacer mon historique"
          kind="ghost"
          small
          onPress={() =>
            Alert.alert('Effacer ton historique ?', `Tes prises enregistrées seront supprimées. Celles de ${partnerName} ne changent pas.`, [
              {
                text: 'Effacer',
                style: 'destructive',
                onPress: () =>
                  clearMyDoses()
                    .then(fetchAll)
                    .then(setData, (e) => setError(String(e))),
              },
              { text: 'Annuler', style: 'cancel' },
            ])
          }
        />
      ) : null}
      {history(`Prises de ${partnerName} · 7 derniers jours`, data?.theirs ?? [])}

      {dose && !open ? (
        <Button title="Fermer" kind="ghost" onPress={() => (router.canGoBack() ? router.back() : router.replace('/calendrier'))} />
      ) : null}
    </SubScreen>
  );
}
