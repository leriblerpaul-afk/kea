import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import type { CategoryProgress } from '@/lib/wishFilters';
import { progressLabel } from '@/lib/wishFilters';
import { useColors } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';

import { Card } from '../ui/Card';
import { Text } from '../ui/Text';

function Bar({ ratio, color, track, height = 10 }: { ratio: number; color: string; track: string; height?: number }) {
  const value = useSharedValue(0);
  useEffect(() => {
    value.set(withTiming(Math.max(0, Math.min(1, ratio)), { duration: 700 }));
  }, [ratio, value]);
  const style = useAnimatedStyle(() => ({ width: `${value.value * 100}%` }));
  return (
    <View style={{ height, borderRadius: radius.pill, backgroundColor: track, overflow: 'hidden' }}>
      <Animated.View style={[{ height: '100%', borderRadius: radius.pill, backgroundColor: color }, style]} />
    </View>
  );
}

/** Compteur motivant + barres de progression par catégorie (dépliables). */
export function ProgressCard({ done, total, byCategory }: { done: number; total: number; byCategory: CategoryProgress[] }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  return (
    <Animated.View layout={LinearTransition}>
      <Card style={{ gap: spacing.sm }}>
        <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityHint="Affiche la progression par catégorie">
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }}>
            <Text variant="title" tone="primary">
              {done}
            </Text>
            <Text tone="muted" style={{ flex: 1 }}>
              {progressLabel(done, total).replace(/^\d+ /, '')}
            </Text>
            <Text variant="caption" tone="primary" style={{ fontWeight: '700' }}>
              {open ? 'Masquer' : 'Détail'}
            </Text>
          </View>
          <View style={{ marginTop: spacing.sm }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: total, now: done }}>
            <Bar ratio={total ? done / total : 0} color={c.accent} track={c.surfaceAlt} height={12} />
          </View>
        </Pressable>
        {open && (
          <Animated.View entering={FadeIn} exiting={FadeOut} style={{ gap: spacing.md, marginTop: spacing.sm }}>
            {byCategory.map((p) => (
              <View key={p.category?.id ?? 'none'} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row' }}>
                  <Text variant="caption" style={{ flex: 1 }}>
                    {p.category ? `${p.category.emoji}  ${p.category.name}` : 'Sans catégorie'}
                  </Text>
                  <Text variant="caption" tone="muted">
                    {p.done}/{p.total}
                  </Text>
                </View>
                <Bar ratio={p.total ? p.done / p.total : 0} color={c.primary} track={c.surfaceAlt} height={6} />
              </View>
            ))}
          </Animated.View>
        )}
      </Card>
    </Animated.View>
  );
}
