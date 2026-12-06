import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { useSyncState } from '@/data/DataProvider';
import { useColors } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';

import { Text } from './ui/Text';

/** Petite pastille discrète : hors ligne, envoi en cours, modifications en attente. Invisible quand tout est à jour. */
export function SyncBadge() {
  const c = useColors();
  const { status, pending } = useSyncState();
  const pulse = useSharedValue(1);

  useEffect(() => {
    pulse.set(status === 'syncing' ? withRepeat(withTiming(0.3, { duration: 700 }), -1, true) : withTiming(1));
  }, [status, pulse]);
  const dot = useAnimatedStyle(() => ({ opacity: pulse.value }));

  let label: string | null = null;
  let color = c.primary;
  if (status === 'offline') {
    label = pending > 0 ? `Hors ligne · ${pending} en attente` : 'Hors ligne';
    color = c.textMuted;
  } else if (status === 'error') {
    label = 'Synchro en pause';
    color = c.danger;
  } else if (pending > 0) {
    label = `${pending} à envoyer`;
  }
  if (!label) return null;

  return (
    <Animated.View
      entering={FadeIn}
      exiting={FadeOut}
      accessibilityLiveRegion="polite"
      accessibilityLabel={label}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xs,
        paddingHorizontal: spacing.sm,
        paddingVertical: spacing.xs,
        borderRadius: radius.pill,
        backgroundColor: c.surfaceAlt,
      }}>
      <Animated.View style={dot}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      </Animated.View>
      <Text variant="caption" tone="muted" maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
    </Animated.View>
  );
}
