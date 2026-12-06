import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Mascot, type MascotMood } from '@/components/Mascot';
import { spacing } from '@/theme/themes';

import { Text } from './Text';

interface EmptyStateProps {
  title: string;
  message?: string;
  mood?: MascotMood;
  action?: ReactNode;
}

/** Écran vide avec la mascotte qui se balance doucement. */
export function EmptyState({ title, message, mood = 'curious', action }: EmptyStateProps) {
  const tilt = useSharedValue(0);
  useEffect(() => {
    tilt.set(
      withRepeat(
      withSequence(
        withTiming(-4, { duration: 1400, easing: Easing.inOut(Easing.sin) }),
        withTiming(4, { duration: 1400, easing: Easing.inOut(Easing.sin) }),
      ),
        -1,
        true,
      ),
    );
  }, [tilt]);
  const sway = useAnimatedStyle(() => ({ transform: [{ rotate: `${tilt.value}deg` }] }));

  return (
    <Animated.View entering={FadeInDown.duration(400)} style={{ alignItems: 'center', paddingVertical: spacing.xxl, gap: spacing.md }}>
      <Animated.View style={sway}>
        <Mascot size={150} mood={mood} />
      </Animated.View>
      <Text variant="heading" center>
        {title}
      </Text>
      {message ? (
        <Text tone="muted" center style={{ maxWidth: 320 }}>
          {message}
        </Text>
      ) : null}
      {action ? <View style={{ marginTop: spacing.sm }}>{action}</View> : null}
    </Animated.View>
  );
}
