import * as Haptics from 'expo-haptics';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';

import { Icon, type IconName } from './Icon';
import { Text } from './ui/Text';

const TABS: Record<string, { label: string; icon: IconName }> = {
  calendrier: { label: 'Calendrier', icon: 'calendar' },
  envies: { label: '10 000', icon: 'list' },
  souvenirs: { label: 'Souvenirs', icon: 'photo' },
  reglages: { label: 'Réglages', icon: 'settings' },
};

const SPRING = { damping: 18, stiffness: 220, mass: 0.8 };

/** Barre d'onglets flottante, avec une pastille animée sous l'onglet actif. */
export function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const tabWidth = width / state.routes.length;
  const x = useSharedValue(0);

  useEffect(() => {
    x.set(withSpring(state.index * tabWidth, SPRING));
  }, [state.index, tabWidth, x]);

  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, spacing.md) }]} pointerEvents="box-none">
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width - spacing.sm * 2)}
        accessibilityRole="tablist"
        style={[
          styles.bar,
          {
            backgroundColor: c.surface,
            borderColor: c.border,
            shadowColor: c.shadow,
            shadowOpacity: theme.dark ? 0.5 : 0.12,
          },
        ]}>
        {width > 0 && (
          <Animated.View
            style={[styles.pill, { width: tabWidth, backgroundColor: c.primary + (theme.dark ? '33' : '22') }, pill]}
          />
        )}
        {state.routes.map((route, index) => {
          const meta = TABS[route.name] ?? { label: route.name, icon: 'list' as IconName };
          const focused = state.index === index;
          const color = focused ? c.primary : c.textMuted;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={meta.label}
              accessibilityState={{ selected: focused }}
              onPress={() => {
                if (!focused) {
                  Haptics.selectionAsync().catch(() => {});
                  navigateToTab(route.key);
                }
              }}
              style={styles.tab}>
              <Icon name={meta.icon} color={color} size={24} strokeWidth={focused ? 2.4 : 2} />
              <Text
                variant="caption"
                maxFontSizeMultiplier={1.2}
                numberOfLines={1}
                style={{ color, fontWeight: focused ? '700' : '500', fontSize: 12 }}>
                {meta.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.lg },
  bar: {
    flexDirection: 'row',
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.sm,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  pill: { position: 'absolute', top: spacing.sm, bottom: spacing.sm, left: spacing.sm, borderRadius: radius.lg },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.sm, gap: 2, minHeight: 52 },
});

/** Hauteur à réserver en bas des écrans pour ne pas passer sous la barre. */
export const TAB_BAR_SPACE = 110;
