import { createElement } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';

interface DateTimeFieldProps {
  value: Date;
  onChange: (d: Date) => void;
  mode: 'date' | 'time';
  label?: string;
  minimumDate?: Date;
  maximumDate?: Date;
}

const pad = (n: number) => String(n).padStart(2, '0');
const dateValue = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const timeValue = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Version web : champ date / heure du navigateur (sélecteur natif de Safari sur iPhone). */
export function DateTimeField({ value, onChange, mode, label, minimumDate, maximumDate }: DateTimeFieldProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  return (
    <View style={{ alignItems: 'flex-start' }}>
      {createElement('input', {
        type: mode,
        'aria-label': label ?? (mode === 'date' ? 'Date' : 'Heure'),
        value: mode === 'date' ? dateValue(value) : timeValue(value),
        min: mode === 'date' && minimumDate ? dateValue(minimumDate) : undefined,
        max: mode === 'date' && maximumDate ? dateValue(maximumDate) : undefined,
        step: mode === 'time' ? 300 : undefined,
        onChange: (e: { target: { value: string } }) => {
          const v = e.target.value;
          if (!v) return;
          const next = new Date(value);
          if (mode === 'date') {
            const [y, m, d] = v.split('-').map(Number);
            next.setFullYear(y, m - 1, d);
          } else {
            const [h, min] = v.split(':').map(Number);
            next.setHours(h, min, 0, 0);
          }
          onChange(next);
        },
        style: {
          fontFamily: '-apple-system, BlinkMacSystemFont, system-ui, sans-serif',
          fontSize: 16,
          fontWeight: 600,
          color: c.text,
          background: c.surfaceAlt,
          border: 'none',
          borderRadius: radius.sm,
          padding: `${spacing.sm}px ${spacing.md}px`,
          minHeight: 40,
          colorScheme: theme.dark ? 'dark' : 'light',
        },
      })}
    </View>
  );
}
