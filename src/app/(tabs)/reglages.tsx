import * as Haptics from 'expo-haptics';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing, THEME_ORDER, THEMES } from '@/theme/themes';

export default function ReglagesScreen() {
  const { theme, setThemeId } = useTheme();
  const c = theme.colors;

  return (
    <Screen title="Réglages">
      <Card style={{ gap: spacing.md }}>
        <Text variant="subheading" accessibilityRole="header">
          Thème
        </Text>
        <Text variant="caption" tone="muted">
          Chacun choisit le sien, il n'est pas imposé à l'autre.
        </Text>
        <View style={{ gap: spacing.sm }} accessibilityRole="radiogroup">
          {THEME_ORDER.map((id) => {
            const t = THEMES[id];
            const selected = id === theme.id;
            return (
              <Pressable
                key={id}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={`${t.name}, ${t.description}`}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setThemeId(id);
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  padding: spacing.md,
                  borderRadius: radius.md,
                  borderWidth: 2,
                  borderColor: selected ? c.primary : c.border,
                  backgroundColor: selected ? c.surfaceAlt : 'transparent',
                }}>
                <View style={{ flexDirection: 'row' }}>
                  {[t.colors.background, t.colors.primary, t.colors.accent].map((col, i) => (
                    <View
                      key={i}
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 14,
                        backgroundColor: col,
                        marginLeft: i === 0 ? 0 : -8,
                        borderWidth: 2,
                        borderColor: c.surface,
                      }}
                    />
                  ))}
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="label">{t.name}</Text>
                  <Text variant="caption" tone="muted">
                    {t.description}
                  </Text>
                </View>
                {selected && <Icon name="check" color={c.primary} />}
              </Pressable>
            );
          })}
        </View>
      </Card>
    </Screen>
  );
}
