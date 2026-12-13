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
import { answerDose, doseLabel, getDose, pendingDose, recentDoses, STATUS_LABEL, type Dose } from '@/lib/meds';
import { useColors } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/themes';

const dayLabel = (d: Dose) => new Date(d.due_at).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

/** Prise de médicaments : « Pris » / « Pas pris » (ouvert depuis la notification ou le bandeau). */
export default function MedicamentScreen() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [dose, setDose] = useState<Dose | null | undefined>(undefined);
  const [history, setHistory] = useState<Dose[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    const d = id ? await getDose(id) : await pendingDose();
    return { d, h: await recentDoses() };
  }, [id]);
  const apply = ({ d, h }: { d: Dose | null; h: Dose[] }) => {
    setDose(d);
    setHistory(h);
  };

  useEffect(() => {
    fetchAll().then(apply, () => setDose(null));
  }, [fetchAll]);

  async function answer(taken: boolean) {
    if (!dose) return;
    setBusy(true);
    setError(null);
    try {
      await answerDose(dose.id, taken);
      if (taken) celebrate();
      apply(await fetchAll());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const tone = (s: Dose['status']) => (s === 'taken' ? c.success : s === 'pending' ? c.primary : c.danger);

  return (
    <SubScreen title="Médicaments">
      {dose === undefined ? (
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
              <Text variant="heading" center>
                {doseLabel(dose)}
              </Text>
              <Text tone="muted" center>
                {dayLabel(dose)}
              </Text>
            </View>
            {dose.status === 'pending' || dose.status === 'missed' ? (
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
                <Icon name={dose.status === 'taken' ? 'check' : 'close'} color={tone(dose.status)} />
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

      {history.length > 0 ? (
        <Card style={{ gap: spacing.sm }}>
          <Text variant="label">7 derniers jours</Text>
          {history.map((d) => (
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
      ) : null}

      {dose && dose.status !== 'pending' && dose.status !== 'missed' ? (
        <Button title="Fermer" kind="ghost" onPress={() => (router.canGoBack() ? router.back() : router.replace('/calendrier'))} />
      ) : null}
    </SubScreen>
  );
}
