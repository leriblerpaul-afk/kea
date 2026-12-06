import * as Haptics from 'expo-haptics';
import { memo, useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import type { Wish, WishCategory } from '@/data/tables';
import { fromKey, formatShortDate } from '@/lib/dates';
import { budgetLabel } from '@/lib/wishFilters';
import { useColors } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';

import { Icon } from '../Icon';
import { Text } from '../ui/Text';

interface WishRowProps {
  wish: Wish;
  category?: WishCategory;
  showCategory?: boolean;
  /** Date prévue au calendrier (envie pas encore faite). */
  plannedOn?: string;
  onPress: () => void;
  onToggleDone: () => void;
  onToggleFavorite: () => void;
}

/** Ligne d'envie : case à cocher animée, titre, lieu et budget, cœur favori. */
export const WishRow = memo(function WishRow({ wish, category, showCategory, plannedOn, onPress, onToggleDone, onToggleFavorite }: WishRowProps) {
  const c = useColors();
  const done = wish.status === 'done';
  const progress = useSharedValue(done ? 1 : 0);
  const pop = useSharedValue(1);
  const heart = useSharedValue(1);

  useEffect(() => {
    progress.set(withTiming(done ? 1 : 0, { duration: 220 }));
  }, [done, progress]);

  const box = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], ['transparent', c.primary]),
    borderColor: interpolateColor(progress.value, [0, 1], [c.textMuted, c.primary]),
    transform: [{ scale: pop.value }],
  }));
  const heartStyle = useAnimatedStyle(() => ({ transform: [{ scale: heart.value }] }));

  const sub = [
    showCategory && category ? `${category.emoji} ${category.name}` : null,
    wish.location,
    budgetLabel(wish.budget),
    done && wish.done_on ? `fait le ${formatShortDate(fromKey(wish.done_on))}` : null,
    !done && plannedOn ? `prévu le ${formatShortDate(fromKey(plannedOn))}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${wish.title}${sub ? `, ${sub}` : ''}`}
      accessibilityHint="Ouvre le détail"
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.md,
        borderRadius: radius.md,
        backgroundColor: c.surface,
        opacity: pressed ? 0.85 : 1,
        borderWidth: 1,
        borderColor: c.border,
      })}>
      <Pressable
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
          pop.set(withSequence(withSpring(1.25, { damping: 6, stiffness: 400 }), withSpring(1)));
          onToggleDone();
        }}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={done ? `Remettre « ${wish.title} » à faire` : `Cocher « ${wish.title} » comme faite`}
        hitSlop={10}>
        <Animated.View style={[{ width: 28, height: 28, borderRadius: 14, borderWidth: 2, alignItems: 'center', justifyContent: 'center' }, box]}>
          {done && <Icon name="check" color={c.onPrimary} size={18} strokeWidth={3} />}
        </Animated.View>
      </Pressable>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="label" numberOfLines={2} style={done ? { textDecorationLine: 'line-through', color: c.textMuted } : undefined}>
          {wish.title}
        </Text>
        {sub ? (
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>
      <Pressable
        onPress={() => {
          Haptics.selectionAsync().catch(() => {});
          heart.set(withSequence(withSpring(1.35, { damping: 5, stiffness: 400 }), withSpring(1)));
          onToggleFavorite();
        }}
        accessibilityRole="button"
        accessibilityLabel={wish.is_favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
        accessibilityState={{ selected: wish.is_favorite }}
        hitSlop={10}>
        <Animated.View style={heartStyle}>
          <Icon name={wish.is_favorite ? 'heart' : 'heart-outline'} color={wish.is_favorite ? c.accent : c.textMuted} size={24} />
        </Animated.View>
      </Pressable>
    </Pressable>
  );
});
