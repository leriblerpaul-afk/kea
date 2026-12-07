import * as Haptics from 'expo-haptics';
import { memo } from 'react';
import { Pressable, View } from 'react-native';

import type { CalendarEvent, EventCategory } from '@/data/tables';
import { monthGrid, sameDay, toKey, WEEKDAYS_LETTER, WEEKDAYS, type DateKey, formatLongDate } from '@/lib/dates';
import { useColors } from '@/theme/ThemeProvider';
import { radius } from '@/theme/themes';

import { Text } from '../ui/Text';
import { layoutSpans } from './spans';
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

const BAR = 10;
const LANE = BAR + 1; // une barre + 1 px d'écart
const BARS_TOP = 26; // padding 2 + numéro du jour 24

/** Grille du mois : 6 semaines ; un événement sur plusieurs jours forme une barre continue. */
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
  const maxLanes = Math.max(1, Math.floor((cellHeight - BARS_TOP + 1) / LANE));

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
      {Array.from({ length: 6 }, (_, w) => {
        const week = days.slice(w * 7, w * 7 + 7);
        return (
          <View key={w} style={{ flexDirection: 'row' }}>
            {week.map((d) => {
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
                        style={{
                          fontSize: 13,
                          fontWeight: isToday || isSelected ? '700' : '500',
                          color: isToday ? c.onPrimary : c.text,
                        }}>
                        {d.getDate()}
                      </Text>
                    </View>
                  </View>
                  {compact ? (
                    <View
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'center',
                        gap: 2,
                        flexWrap: 'wrap',
                      }}>
                      {events.slice(0, 4).map((e) => (
                        <View
                          key={e.id}
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: 3,
                            backgroundColor: eventColors(e, categoryById, c.primary).bg,
                          }}
                        />
                      ))}
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
            {!compact && <WeekBars week={week} month={month} byDay={byDay} categoryById={categoryById} maxLanes={maxLanes} />}
          </View>
        );
      })}
    </View>
  );
});

/** Barres d'une semaine, posées par-dessus les cases (les appuis passent aux cases). */
function WeekBars({
  week,
  month,
  byDay,
  categoryById,
  maxLanes,
}: {
  week: Date[];
  month: Date;
  byDay: Map<DateKey, CalendarEvent[]>;
  categoryById: Map<string, EventCategory>;
  maxLanes: number;
}) {
  const c = useColors();
  const { spans, lanesByDay } = layoutSpans(week, byDay);
  // Jours trop chargés : la dernière ligne affiche « +N » à la place des barres.
  const hidden = lanesByDay.map((lanes) => {
    const over = lanes.filter((l) => l >= maxLanes).length;
    return over ? over + lanes.filter((l) => l === maxLanes - 1).length : 0;
  });
  const pieces: {
    key: string;
    span: (typeof spans)[number];
    start: number;
    end: number;
  }[] = [];
  for (const s of spans) {
    if (s.lane >= maxLanes) continue;
    if (s.lane < maxLanes - 1) {
      pieces.push({ key: s.event.id, span: s, start: s.start, end: s.end });
      continue;
    }
    let from = -1;
    for (let col = s.start; col <= s.end + 1; col++) {
      const free = col <= s.end && !hidden[col];
      if (free && from < 0) from = col;
      if (!free && from >= 0) {
        pieces.push({
          key: `${s.event.id}:${from}`,
          span: s,
          start: from,
          end: col - 1,
        });
        from = -1;
      }
    }
  }

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: BARS_TOP,
        bottom: 0,
      }}>
      {pieces.map(({ key, span, start, end }) => {
        const { bg, fg } = eventColors(span.event, categoryById, c.primary);
        const openLeft = start === span.start ? span.before : true;
        const openRight = end === span.end ? span.after : true;
        const faded = week.slice(start, end + 1).every((d) => d.getMonth() !== month.getMonth());
        return (
          <View
            key={key}
            style={{
              position: 'absolute',
              top: span.lane * LANE,
              left: `${(start / 7) * 100}%`,
              width: `${((end - start + 1) / 7) * 100}%`,
              paddingLeft: openLeft ? 0 : 2,
              paddingRight: openRight ? 0 : 2,
              opacity: faded ? 0.38 : 1,
            }}>
            <View
              style={{
                backgroundColor: bg,
                height: BAR,
                justifyContent: 'center',
                paddingHorizontal: 2,
                borderTopLeftRadius: openLeft ? 0 : 3,
                borderBottomLeftRadius: openLeft ? 0 : 3,
                borderTopRightRadius: openRight ? 0 : 3,
                borderBottomRightRadius: openRight ? 0 : 3,
              }}>
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1}
                style={{
                  fontSize: 8,
                  lineHeight: 10,
                  color: fg,
                  fontWeight: '600',
                }}>
                {span.event.title}
              </Text>
            </View>
          </View>
        );
      })}
      {hidden.map((n, col) =>
        n ? (
          <View
            key={`more${col}`}
            style={{
              position: 'absolute',
              top: (maxLanes - 1) * LANE,
              height: BAR,
              left: `${(col / 7) * 100}%`,
              width: `${100 / 7}%`,
              justifyContent: 'center',
            }}>
            <Text maxFontSizeMultiplier={1} tone="muted" style={{ fontSize: 8, lineHeight: 10, textAlign: 'center' }}>
              +{n}
            </Text>
          </View>
        ) : null,
      )}
    </View>
  );
}
