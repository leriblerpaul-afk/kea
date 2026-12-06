import { useState } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';

import { useColors } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';

import { Text } from './Text';

interface TextFieldProps extends TextInputProps {
  label?: string;
  hint?: string;
  error?: string | null;
}

/** Champ de saisie arrondi avec libellé, aide et message d'erreur. */
export function TextField({ label, hint, error, style, onFocus, onBlur, ...rest }: TextFieldProps) {
  const c = useColors();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: spacing.xs }}>
      {label ? <Text variant="label">{label}</Text> : null}
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.textMuted}
        maxFontSizeMultiplier={1.6}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        {...rest}
        style={[
          {
            minHeight: 50,
            borderRadius: radius.md,
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.md,
            backgroundColor: c.surfaceAlt,
            color: c.text,
            fontSize: 16,
            borderWidth: 2,
            borderColor: error ? c.danger : focused ? c.primary : 'transparent',
          },
          style,
        ]}
      />
      {error ? (
        <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}
