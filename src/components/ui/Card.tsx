import { View, type ViewProps } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';

/** Carte arrondie avec ombre légère. */
export function Card({ style, ...rest }: ViewProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  return (
    <View
      {...rest}
      style={[
        {
          backgroundColor: c.surface,
          borderRadius: radius.lg,
          padding: spacing.lg,
          borderWidth: theme.dark ? 1 : 0,
          borderColor: c.border,
          shadowColor: c.shadow,
          shadowOpacity: theme.dark ? 0.4 : 0.08,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 6 },
          elevation: 3,
        },
        style,
      ]}
    />
  );
}
