import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Platform, Pressable, View } from 'react-native';

import { formatShortDate, formatTime, WEEKDAYS_SHORT, weekdayIndex } from '@/lib/dates';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';

import { Text } from './Text';

interface DateTimeFieldProps {
  value: Date;
  onChange: (d: Date) => void;
  mode: 'date' | 'time';
  label?: string;
  minimumDate?: Date;
  maximumDate?: Date;
}

/** Choix d'une date ou d'une heure : boîte de dialogue native sur Android, sélecteur compact sur iPhone. */
export function DateTimeField({ value, onChange, mode, label, minimumDate, maximumDate }: DateTimeFieldProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  const text = mode === 'date' ? `${WEEKDAYS_SHORT[weekdayIndex(value)]} ${formatShortDate(value)} ${value.getFullYear()}` : formatTime(value);

  if (Platform.OS === 'ios') {
    return (
      <View accessibilityLabel={label} style={{ alignItems: 'flex-start' }}>
        <DateTimePicker
          value={value}
          mode={mode}
          display="compact"
          locale="fr-FR"
          minuteInterval={5}
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          accentColor={c.primary}
          themeVariant={theme.dark ? 'dark' : 'light'}
          onChange={(_e, d) => d && onChange(d)}
        />
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label ?? (mode === 'date' ? 'Date' : 'Heure')} : ${text}`}
      onPress={() =>
        DateTimePickerAndroid.open({
          value,
          mode,
          is24Hour: true,
          minimumDate,
          maximumDate,
          firstDayOfWeek: 1,
          onChange: (e, d) => {
            if (e.type === 'set' && d) onChange(d);
          },
        })
      }
      style={{
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: radius.sm,
        backgroundColor: c.surfaceAlt,
        minHeight: 40,
        justifyContent: 'center',
      }}>
      <Text variant="label">{text}</Text>
    </Pressable>
  );
}
