import * as Haptics from 'expo-haptics';
import { memo } from 'react';
import { Pressable, View } from 'react-native';

import type { CalendarEvent, EventCategory } from '@/data/tables';
import { monthGrid, sameDay, toKey, WEEKDAYS_LETTER, WEEKDAYS, type DateKey, formatLongDate } from '@/lib/dates';
import { useColors } from '@/theme/ThemeProvider';
import { radius } from '@/theme/themes';

import { Text } from '../ui/Text';
import { eventColors } from './useCalendar';

interface MonthGridProps {
  month: Date;
  byDay: Map<DateKey, CalendarEvent[]>;
  categoryById: Map<string, EventCategory>;
  /** Jour sélectionné (vue mois) */
  selectedKey?: DateKey | null;
  /** Multi-sélection (saisie en masse) */
  multi?: Set<DateKey>;
  onPressDay: (key: DateKey) => void;
  onLongPressDay?: (key: DateKey) => void;
  cellHeight?: number;
  compact?: boolean;
}

const MAX_CHIPS = 3;

/** Grille du mois : 6 semaines, petits bandeaux colorés par événement. */
export const MonthGrid = memo(function MonthGrid({
  month,
  byDay,
  categoryById,
  selectedKey,
  multi,
  onPressDay,
  onLongPressDay,
  cellHeight = 64,
  compact,
}: MonthGridProps) {
  const c = useColors();
  const days = monthGrid(month);
  const today = new Date();

  return (
    <View>
      <View style={{ flexDirection: 'row', marginBottom: 4 }}>
        {WEEKDAYS_LETTER.map((l, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center' }} accessibilityLabel={WEEKDAYS[i]}>
            <Text variant="caption" tone="muted" maxFontSizeMultiplier={1.2} style={{ fontWeight: '600' }}>
              {l}
            </Text>
          </View>
        ))}
      </View>
      {Array.from({ length: 6 }, (_, w) => (
        <View key={w} style={{ flexDirection: 'row' }}>
          {days.slice(w * 7, w * 7 + 7).map((d) => {
            const key = toKey(d);
            const inMonth = d.getMonth() === month.getMonth();
            const isToday = sameDay(d, today);
            const isSelected = selectedKey === key;
            const isMulti = multi?.has(key) ?? false;
            const events = byDay.get(key) ?? [];
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected || isMulti }}
                accessibilityLabel={`${formatLongDate(d)}${events.length ? `, ${events.length} événement${events.length > 1 ? 's' : ''}` : ''}`}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  onPressDay(key);
                }}
                onLongPress={onLongPressDay ? () => onLongPressDay(key) : undefined}
                style={{
                  flex: 1,
                  height: cellHeight,
                  padding: 2,
                  borderRadius: radius.sm,
                  backgroundColor: isMulti ? c.primary + '33' : isSelected ? c.surfaceAlt : 'transparent',
                  borderWidth: isMulti ? 2 : 0,
                  borderColor: c.primary,
                  opacity: inMonth ? 1 : 0.38,
                }}>
                <View style={{ alignItems: 'center', marginBottom: 2 }}>
                  <View
                    style={{
                      minWidth: 24,
                      height: 24,
                      borderRadius: 12,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: isToday ? c.primary : 'transparent',
                    }}>
                    <Text
                      maxFontSizeMultiplier={1.2}
                      style={{ fontSize: 13, fontWeight: isToday || isSelected ? '700' : '500', color: isToday ? c.onPrimary : c.text }}>
                      {d.getDate()}
                    </Text>
                  </View>
                </View>
                {compact ? (
                  <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 2, flexWrap: 'wrap' }}>
                    {events.slice(0, 4).map((e) => (
                      <View key={e.id} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: eventColors(e, categoryById, c.primary).bg }} />
                    ))}
                  </View>
                ) : (
                  <View style={{ gap: 1 }}>
                    {events.slice(0, MAX_CHIPS).map((e) => {
                      const { bg, fg } = eventColors(e, categoryById, c.primary);
                      return (
                        <View key={e.id} style={{ backgroundColor: bg, borderRadius: 3, paddingHorizontal: 2, height: 11, justifyContent: 'center' }}>
                          <Text numberOfLines={1} maxFontSizeMultiplier={1} style={{ fontSize: 8, lineHeight: 10, color: fg, fontWeight: '600' }}>
                            {e.title}
                          </Text>
                        </View>
                      );
                    })}
                    {events.length > MAX_CHIPS && (
                      <Text maxFontSizeMultiplier={1} tone="muted" style={{ fontSize: 8, lineHeight: 10, textAlign: 'center' }}>
                        +{events.length - MAX_CHIPS}
                      </Text>
                    )}
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
});
