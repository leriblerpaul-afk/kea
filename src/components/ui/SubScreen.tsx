import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { useColors } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/themes';

import { Text } from './Text';

interface SubScreenProps {
  title: string;
  right?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  scroll?: boolean;
}

/** Écran secondaire avec bouton retour (catégories, créneaux, saisie en masse…). */
export function SubScreen({ title, right, children, footer, scroll = true }: SubScreenProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const body = scroll ? (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxl }} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  ) : (
    <View style={{ flex: 1, paddingHorizontal: spacing.lg }}>{children}</View>
  );
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingTop: insets.top + spacing.sm,
          paddingHorizontal: spacing.md,
          paddingBottom: spacing.sm,
        }}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/calendrier'))}
          accessibilityRole="button"
          accessibilityLabel="Retour"
          hitSlop={12}
          style={{ padding: 4 }}>
          <Icon name="chevron-left" color={c.text} size={26} />
        </Pressable>
        <Text variant="heading" style={{ flex: 1 }} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
        {right}
      </View>
      {body}
      {footer ? <View style={{ padding: spacing.lg, paddingBottom: insets.bottom + spacing.lg, gap: spacing.sm }}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}
