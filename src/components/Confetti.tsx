import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { onCelebrate } from '@/lib/celebrate';
import { useColors } from '@/theme/ThemeProvider';

const COUNT = 44;
const DURATION = 2200;

function Piece({ index, width, height, colors }: { index: number; width: number; height: number; colors: string[] }) {
  const p = useMemo(() => {
    const r = (n: number) => {
      const x = Math.sin(index * 12.9898 + n * 78.233) * 43758.5453;
      return x - Math.floor(x);
    };
    return {
      x0: width / 2 + (r(1) - 0.5) * 60,
      dx: (r(2) - 0.5) * width * 1.1,
      peak: height * (0.18 + r(3) * 0.25),
      spin: (r(4) - 0.5) * 1440,
      size: 7 + r(5) * 7,
      color: colors[index % colors.length],
      delay: r(6) * 180,
      round: r(7) > 0.6,
    };
  }, [index, width, height, colors]);

  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withDelay(p.delay, withTiming(1, { duration: DURATION, easing: Easing.out(Easing.quad) })));
  }, [t, p.delay]);

  const style = useAnimatedStyle(() => {
    const v = t.value;
    // montée rapide puis chute (parabole)
    const y = height * 0.62 - p.peak * 4 * v * (1 - v) * 1.6 + v * v * height * 0.55;
    return {
      opacity: v < 0.85 ? 1 : (1 - v) / 0.15,
      transform: [{ translateX: p.x0 + p.dx * v }, { translateY: y }, { rotate: `${p.spin * v}deg` }],
    };
  });

  return (
    <Animated.View
      style={[
        { position: 'absolute', left: 0, top: 0, width: p.size, height: p.round ? p.size : p.size * 0.5, borderRadius: p.round ? p.size / 2 : 2, backgroundColor: p.color },
        style,
      ]}
    />
  );
}

/** Confettis plein écran quand une aventure est faite (+ vibration de réussite). */
export function ConfettiHost() {
  const c = useColors();
  const { width, height } = useWindowDimensions();
  const [burst, setBurst] = useState(0);
  // « Réduire les animations » activé : seulement la vibration, pas de confettis.
  const reduceMotion = useReducedMotion();
  const colors = useMemo(() => [c.primary, c.accent, '#F2711C', '#E2B33C', '#3CC6C9', '#E7A6BA', '#8A9A48'], [c.primary, c.accent]);

  useEffect(
    () =>
      onCelebrate(() => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        setBurst((b) => b + 1);
      }),
    [],
  );

  useEffect(() => {
    if (!burst) return;
    const t = setTimeout(() => setBurst(0), DURATION + 400);
    return () => clearTimeout(t);
  }, [burst]);

  if (!burst || reduceMotion) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} key={burst} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: COUNT }, (_, i) => (
        <Piece key={i} index={i + burst * COUNT} width={width} height={height} colors={colors} />
      ))}
    </View>
  );
}
