import { Text as RNText, type TextProps, type TextStyle } from 'react-native';

import { useColors } from '@/theme/ThemeProvider';

type Variant = 'title' | 'heading' | 'subheading' | 'body' | 'caption' | 'label';
type Tone = 'default' | 'muted' | 'primary' | 'accent' | 'danger' | 'onPrimary' | 'onAccent' | 'onDanger';

const VARIANTS: Record<Variant, TextStyle> = {
  title: { fontSize: 30, fontWeight: '800', letterSpacing: -0.5 },
  heading: { fontSize: 22, fontWeight: '700', letterSpacing: -0.3 },
  subheading: { fontSize: 17, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 22 },
  caption: { fontSize: 13, lineHeight: 18 },
  label: { fontSize: 14, fontWeight: '600' },
};

export interface KeaTextProps extends TextProps {
  variant?: Variant;
  tone?: Tone;
  center?: boolean;
}

/** Texte thémé. Les tailles suivent le réglage de police du téléphone (plafonné à x1,6). */
export function Text({ variant = 'body', tone = 'default', center, style, ...rest }: KeaTextProps) {
  const c = useColors();
  const color = {
    default: c.text,
    muted: c.textMuted,
    primary: c.primary,
    accent: c.accent,
    danger: c.danger,
    onPrimary: c.onPrimary,
    onAccent: c.onAccent,
    onDanger: c.onDanger,
  }[tone];
  return (
    <RNText
      maxFontSizeMultiplier={1.6}
      {...rest}
      style={[VARIANTS[variant], { color }, center && { textAlign: 'center' }, style]}
    />
  );
}
