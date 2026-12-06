import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TAB_BAR_SPACE } from '@/components/TabBar';
import { useColors } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/themes';

import { Text } from './Text';

interface ScreenProps {
  title?: string;
  subtitle?: string;
  right?: ReactNode;
  children: ReactNode;
  scroll?: boolean;
  contentStyle?: ViewStyle;
  /** Laisser la place de la barre d'onglets (écrans d'onglets) */
  tabs?: boolean;
}

/** Écran de base : fond du thème, titre en gros et contenu défilant. */
export function Screen({ title, subtitle, right, children, scroll = true, contentStyle, tabs = true }: ScreenProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const header = title ? (
    <View style={styles.header}>
      <View style={{ flex: 1 }}>
        <Text variant="title" accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text variant="body" tone="muted" style={{ marginTop: 2 }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  ) : null;

  const padding = {
    paddingTop: insets.top + spacing.lg,
    paddingBottom: (tabs ? TAB_BAR_SPACE : insets.bottom) + spacing.lg,
    paddingHorizontal: spacing.lg,
  };

  if (!scroll) {
    return (
      <View style={[styles.root, { backgroundColor: c.background }, padding, contentStyle]}>
        {header}
        {children}
      </View>
    );
  }
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={[padding, { gap: spacing.lg }, contentStyle]}
      keyboardShouldPersistTaps="handled">
      {header}
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: spacing.lg },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
