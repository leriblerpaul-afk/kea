import * as Haptics from 'expo-haptics';
import { ActivityIndicator, Pressable, type PressableProps, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { useColors } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';

import { Text } from './Text';

type Kind = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger';

export interface ButtonProps extends Omit<PressableProps, 'style' | 'children'> {
  title: string;
  kind?: Kind;
  loading?: boolean;
  icon?: React.ReactNode;
  style?: ViewStyle;
  small?: boolean;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Bouton arrondi qui s'enfonce légèrement au toucher, avec un petit retour haptique. */
export function Button({ title, kind = 'primary', loading, icon, style, small, disabled, onPress, ...rest }: ButtonProps) {
  const c = useColors();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const palette = {
    primary: { bg: c.primary, fg: 'onPrimary' as const, border: c.primary },
    accent: { bg: c.accent, fg: 'onAccent' as const, border: c.accent },
    secondary: { bg: c.surfaceAlt, fg: 'default' as const, border: c.border },
    ghost: { bg: 'transparent', fg: 'primary' as const, border: 'transparent' },
    danger: { bg: c.danger, fg: 'onDanger' as const, border: c.danger },
  }[kind];

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      disabled={disabled || loading}
      onPressIn={() => scale.set(withSpring(0.96, { damping: 15, stiffness: 300 }))}
      onPressOut={() => scale.set(withSpring(1, { damping: 15, stiffness: 300 }))}
      onPress={(e) => {
        Haptics.selectionAsync().catch(() => {});
        onPress?.(e);
      }}
      {...rest}
      style={[
        {
          minHeight: small ? 38 : 50,
          paddingHorizontal: small ? spacing.md : spacing.xl,
          borderRadius: radius.pill,
          backgroundColor: palette.bg,
          borderWidth: 1,
          borderColor: palette.border,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: spacing.sm,
          opacity: disabled ? 0.5 : 1,
        },
        animated,
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={kind === 'primary' ? c.onPrimary : c.text} />
      ) : (
        <>
          {icon}
          <Text
            variant="label"
            tone={palette.fg}
            style={[{ fontSize: small ? 14 : 16 }, kind === 'danger' && { color: c.onDanger }]}>
            {title}
          </Text>
        </>
      )}
    </AnimatedPressable>
  );
}
