import { useEffect } from 'react';
import Animated, { useAnimatedProps, useReducedMotion, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useTheme } from '@/theme/ThemeProvider';

import { LOGO } from './logoShape';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface LogoProps {
  size?: number;
  /** Les deux ronds se rapprochent à l'apparition (désactivé si « réduire les animations »). */
  animated?: boolean;
  accessibilityLabel?: string;
}

/** Logo Tandem aux couleurs du thème choisi. */
export function Logo({ size = 160, animated = true, accessibilityLabel = 'Logo Tandem' }: LogoProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  const reduced = useReducedMotion();
  const gap = useSharedValue(animated && !reduced ? 10 : 0);

  useEffect(() => {
    gap.set(withDelay(150, withSpring(0, { damping: 9, stiffness: 120 })));
  }, [gap]);

  const aProps = useAnimatedProps(() => ({ cx: LOGO.dots.a[0] - gap.value }));
  const bProps = useAnimatedProps(() => ({ cx: LOGO.dots.b[0] + gap.value }));
  const cs = LOGO.cellSize;
  const { body } = LOGO;

  return (
    <Svg width={size} height={size} viewBox="0 0 200 200" accessibilityLabel={accessibilityLabel} accessible>
      <Rect x={body.x} y={body.y + 4} width={body.w} height={body.h} rx={body.r} fill={c.shadow} opacity={0.12} />
      <Rect x={body.x} y={body.y} width={body.w} height={body.h} rx={body.r} fill={c.surface} stroke={c.border} strokeWidth={2} />
      <Path d={LOGO.header} fill={c.primary} />
      {LOGO.rings.map((r) => (
        <Rect key={r.x} x={r.x} y={r.y} width={r.w} height={r.h} rx={r.r} fill={c.text} opacity={0.85} />
      ))}
      {LOGO.cells.map(([x, y]) => (
        <Rect key={`${x}-${y}`} x={x - cs / 2} y={y - cs / 2} width={cs} height={cs} rx={4} fill={c.textMuted} opacity={0.35} />
      ))}
      <AnimatedCircle animatedProps={aProps} cy={LOGO.dots.a[1]} r={LOGO.dots.r} fill={c.accent} />
      <AnimatedCircle animatedProps={bProps} cy={LOGO.dots.b[1]} r={LOGO.dots.r} fill={c.primary} fillOpacity={0.9} />
    </Svg>
  );
}
