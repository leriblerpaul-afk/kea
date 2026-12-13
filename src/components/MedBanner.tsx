import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState, Pressable, View } from 'react-native';
import Animated, { FadeInUp, FadeOut } from 'react-native-reanimated';

import { Text } from '@/components/ui/Text';
import { celebrate } from '@/lib/celebrate';
import { answerDose, doseLabel, getMedEnabled, latestDose, pendingDose, STATUS_LABEL, type Dose } from '@/lib/meds';
import { useAuth } from '@/providers/AuthProvider';
import { useColors } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';

/**
 * Bandeau médicaments en haut du calendrier :
 * - sa propre prise en attente, avec réponse directe (si ses rappels sont activés) ;
 * - sinon la dernière prise de l'autre, en lecture seule ;
 * - invisible s'il n'y a rien.
 */
export function MedBanner() {
  const c = useColors();
  const { session, partner } = useAuth();
  const me = session?.user.id;
  const partnerId = partner?.id;
  const partnerName = partner?.display_name || 'Ma moitié';
  const [dose, setDose] = useState<Dose | null>(null);
  const [busy, setBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      const load = async (): Promise<Dose | null> => {
        if (!me) return null;
        const own = (await getMedEnabled(me)) ? await pendingDose(me) : null;
        if (own) return own;
        return partnerId ? latestDose(partnerId) : null;
      };
      const check = () => load().then(setDose, () => setDose(null));
      check();
      const timer = setInterval(check, 60_000);
      const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
      return () => {
        clearInterval(timer);
        sub.remove();
      };
    }, [me, partnerId]),
  );

  if (!dose) return null;
  const theirs = dose.user_id !== me;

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
        accessibilityLabel={`Médicaments${theirs ? ` de ${partnerName}` : ''} : ${doseLabel(dose)}, ${STATUS_LABEL[dose.status]}`}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          padding: spacing.md,
          borderRadius: radius.md,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: theirs ? c.border : c.primary,
        }}>
        <Text style={{ fontSize: 22 }}>💊</Text>
        <View style={{ flex: 1 }}>
          <Text variant="label" numberOfLines={1}>
            {doseLabel(dose)}
          </Text>
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {theirs ? partnerName : 'À valider'}
          </Text>
        </View>
        {theirs ? (
          <Text
            variant="caption"
            style={{ fontWeight: '700', color: dose.status === 'taken' ? c.success : dose.status === 'pending' ? c.primary : c.danger }}>
            {dose.status === 'taken' ? '✅ ' : ''}
            {STATUS_LABEL[dose.status]}
          </Text>
        ) : (
          <>
            {pill('Pas pris', false)}
            {pill('Pris', true)}
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}
