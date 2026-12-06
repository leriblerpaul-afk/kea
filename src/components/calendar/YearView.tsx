import { Pressable, ScrollView, View } from 'react-native';

import type { CalendarEvent } from '@/data/tables';
import { monthGrid, MONTHS, sameDay, toKey, type DateKey } from '@/lib/dates';
import { useColors } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';

import { Text } from '../ui/Text';

interface YearViewProps {
  year: number;
  byDay: Map<DateKey, CalendarEvent[]>;
  onPressMonth: (month: Date) => void;
  bottomInset: number;
}

/** Vue année : 12 mini-mois, les jours occupés teintés. */
export function YearView({ year, byDay, onPressMonth, bottomInset }: YearViewProps) {
  const c = useColors();
  const today = new Date();
  return (
    <ScrollView contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', paddingBottom: bottomInset, gap: spacing.sm }}>
      {MONTHS.map((name, m) => {
        const month = new Date(year, m, 1);
        const days = monthGrid(month);
        const count = days.filter((d) => d.getMonth() === m && byDay.has(toKey(d))).length;
        return (
          <Pressable
            key={m}
            onPress={() => onPressMonth(month)}
            accessibilityRole="button"
            accessibilityLabel={`${name} ${year}, ${count} jour${count > 1 ? 's' : ''} occupé${count > 1 ? 's' : ''}`}
            style={{ width: '31.5%', padding: spacing.sm, borderRadius: radius.md, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
            <Text variant="label" tone={today.getFullYear() === year && today.getMonth() === m ? 'primary' : 'default'} style={{ marginBottom: 4, textTransform: 'capitalize' }}>
              {name}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {days.map((d) => {
                const inMonth = d.getMonth() === m;
                const busy = inMonth && byDay.has(toKey(d));
                const isToday = sameDay(d, today);
                return (
                  <View key={toKey(d)} style={{ width: `${100 / 7}%`, aspectRatio: 1, padding: 0.5 }}>
                    <View
                      style={{
                        flex: 1,
                        borderRadius: 3,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: isToday && inMonth ? c.accent : busy ? c.primary + '55' : 'transparent',
                      }}>
                      <Text maxFontSizeMultiplier={1} style={{ fontSize: 7, color: inMonth ? c.text : 'transparent' }}>
                        {d.getDate()}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
