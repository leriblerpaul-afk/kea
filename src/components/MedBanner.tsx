import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState, Pressable, View } from 'react-native';
import Animated, { FadeInUp, FadeOut } from 'react-native-reanimated';

import { Text } from '@/components/ui/Text';
import { celebrate } from '@/lib/celebrate';
import { answerDose, doseLabel, pendingDose, type Dose } from '@/lib/meds';
import { useColors } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';

/** Bandeau « prise de médicaments en attente », avec réponse directe. Invisible sinon. */
export function MedBanner() {
  const c = useColors();
  const [dose, setDose] = useState<Dose | null>(null);
  const [busy, setBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      const check = () => pendingDose().then(setDose, () => setDose(null));
      check();
      const timer = setInterval(check, 60_000);
      const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
      return () => {
        clearInterval(timer);
        sub.remove();
      };
    }, []),
  );

  if (!dose) return null;

  async function answer(taken: boolean) {
    if (!dose || busy) return;
    setBusy(true);
    try {
      await answerDose(dose.id, taken);
      if (taken) celebrate();
      setDose(null);
    } catch {
      router.push({ pathname: '/medicament', params: { id: dose.id } });
    } finally {
      setBusy(false);
    }
  }

  const pill = (label: string, taken: boolean) => (
    <Pressable
      onPress={() => answer(taken)}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{
        paddingHorizontal: spacing.md,
        paddingVertical: 6,
        borderRadius: radius.pill,
        backgroundColor: taken ? c.primary : c.surfaceAlt,
        opacity: busy ? 0.6 : 1,
      }}>
      <Text variant="caption" tone={taken ? 'onPrimary' : 'default'} style={{ fontWeight: '700' }}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <Animated.View entering={FadeInUp.springify().damping(18)} exiting={FadeOut}>
      <Pressable
        onPress={() => router.push({ pathname: '/medicament', params: { id: dose.id } })}
        accessibilityRole="button"
        accessibilityLabel={`Médicaments : ${doseLabel(dose)}, en attente`}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          padding: spacing.md,
          borderRadius: radius.md,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.primary,
        }}>
        <Text style={{ fontSize: 22 }}>💊</Text>
        <View style={{ flex: 1 }}>
          <Text variant="label" numberOfLines={1}>
            {doseLabel(dose)}
          </Text>
          <Text variant="caption" tone="muted">
            À valider
          </Text>
        </View>
        {pill('Pas pris', false)}
        {pill('Pris', true)}
      </Pressable>
    </Animated.View>
  );
}
