import { useEffect, useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import type { CalendarEvent, EventCategory } from '@/data/tables';
import { addDays, layoutDay, sameDay, startOfDay, toKey, WEEKDAYS_SHORT, weekdayIndex, type DateKey } from '@/lib/dates';
import { isTahiti } from '@/lib/tahiti';
import { useColors } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';

import { Avatar } from '../Avatar';
import { Text } from '../ui/Text';
import { Fleurs } from './Fleurs';
import { layoutSpans } from './spans';
import { eventColors } from './useCalendar';

const HOUR = 52;
const GUTTER = 40;
const ALL_DAY_LANES = 3;
const ALL_DAY_ROW = 21;

interface TimeGridProps {
  days: Date[];
  byDay: Map<DateKey, CalendarEvent[]>;
  categoryById: Map<string, EventCategory>;
  members: Map<string, { name: string; avatar: string | null }>;
  onPressEvent: (e: CalendarEvent) => void;
  onPressSlot: (day: Date, hour: number) => void;
  onPressDayHeader?: (day: Date) => void;
  bottomInset: number;
}

/** Vue jour ou semaine : colonnes horaires, journées entières en haut. */
export function TimeGrid({ days, byDay, categoryById, members, onPressEvent, onPressSlot, onPressDayHeader, bottomInset }: TimeGridProps) {
  const c = useColors();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const today = new Date();
  const single = days.length === 1;

  useEffect(() => {
    const t = setTimeout(() => scroll.current?.scrollTo({ y: HOUR * 7, animated: false }), 0);
    return () => clearTimeout(t);
  }, []);

  const allDay = layoutSpans(days, byDay, (e) => e.all_day).spans.filter((s) => s.lane < ALL_DAY_LANES);
  const allDayLanes = allDay.reduce((n, s) => Math.max(n, s.lane + 1), 0);
  const hasAllDay = allDayLanes > 0;

  return (
    <View style={{ flex: 1 }}>
      {!single && (
        <View
          style={{
            flexDirection: 'row',
            paddingLeft: GUTTER,
            marginBottom: spacing.xs,
          }}>
          {days.map((d) => {
            const isToday = sameDay(d, today);
            return (
              <Pressable
                key={toKey(d)}
                onPress={() => onPressDayHeader?.(d)}
                accessibilityRole="button"
                style={{ flex: 1, alignItems: 'center', gap: 2 }}>
                <Text variant="caption" tone="muted" maxFontSizeMultiplier={1.2}>
                  {WEEKDAYS_SHORT[weekdayIndex(d)].replace('.', '')}
                </Text>
                <View
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 14,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: isToday ? c.primary : 'transparent',
                  }}>
                  <Text
                    maxFontSizeMultiplier={1.2}
                    style={{
                      fontWeight: '700',
                      color: isToday ? c.onPrimary : c.text,
                    }}>
                    {d.getDate()}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}

      {hasAllDay && (
        <View
          style={{
            marginLeft: GUTTER,
            height: allDayLanes * ALL_DAY_ROW,
            marginBottom: spacing.xs,
          }}>
          {allDay.map(({ event: e, start, end, lane, before, after }) => {
            const { bg, fg } = eventColors(e, categoryById, c.primary);
            return (
              <Pressable
                key={e.id}
                onPress={() => onPressEvent(e)}
                accessibilityRole="button"
                accessibilityLabel={`${e.title}, toute la journée`}
                style={{
                  position: 'absolute',
                  top: lane * ALL_DAY_ROW,
                  height: ALL_DAY_ROW - 2,
                  left: `${(start / days.length) * 100}%`,
                  width: `${((end - start + 1) / days.length) * 100}%`,
                  paddingLeft: before ? 0 : 1,
                  paddingRight: after ? 0 : 1,
                }}>
                <View
                  style={{
                    flex: 1,
                    justifyContent: 'center',
                    backgroundColor: bg,
                    overflow: 'hidden',
                    paddingLeft: 4,
                    paddingRight: single && isTahiti(e) ? 42 : 4,
                    borderTopLeftRadius: before ? 0 : 6,
                    borderBottomLeftRadius: before ? 0 : 6,
                    borderTopRightRadius: after ? 0 : 6,
                    borderBottomRightRadius: after ? 0 : 6,
                  }}>
                  <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ color: fg, fontSize: 11, fontWeight: '600' }}>
                    {e.title}
                  </Text>
                  {single && isTahiti(e) ? <Fleurs height={ALL_DAY_ROW - 2} count={2} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      )}

      <ScrollView ref={scroll} contentContainerStyle={{ paddingBottom: bottomInset }} showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', height: HOUR * 24 }}>
          <View style={{ width: GUTTER }}>
            {Array.from({ length: 24 }, (_, h) => (
              <Text
                key={h}
                variant="caption"
                tone="muted"
                maxFontSizeMultiplier={1.1}
                style={{
                  position: 'absolute',
                  top: h * HOUR - 7,
                  right: 6,
                  fontSize: 11,
                }}>
                {h === 0 ? '' : `${h} h`}
              </Text>
            ))}
          </View>
          {days.map((d) => {
            const timed = (byDay.get(toKey(d)) ?? []).filter((e) => !e.all_day);
            const layout = layoutDay(timed, d);
            const isToday = sameDay(d, today);
            const nowTop = ((today.getTime() - startOfDay(today).getTime()) / 60000 / 60) * HOUR;
            return (
              <View key={toKey(d)} style={{ flex: 1, borderLeftWidth: 1, borderColor: c.border }}>
                {Array.from({ length: 24 }, (_, h) => (
                  <Pressable
                    key={h}
                    accessibilityLabel={`Ajouter à ${h} h`}
                    onPress={() => onPressSlot(d, h)}
                    style={{
                      height: HOUR,
                      borderTopWidth: 1,
                      borderColor: c.border + '88',
                    }}
                  />
                ))}
                {layout.map(({ item, top, height, column, columns }) => {
                  const { bg, fg } = eventColors(item, categoryById, c.primary);
                  const author = item.created_by ? members.get(item.created_by) : undefined;
                  const w = 100 / columns;
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => onPressEvent(item)}
                      accessibilityRole="button"
                      accessibilityLabel={item.title}
                      style={{
                        position: 'absolute',
                        top: (top / 60) * HOUR + 1,
                        height: (height / 60) * HOUR - 2,
                        left: `${column * w}%`,
                        width: `${w}%`,
                        paddingHorizontal: 1,
                      }}>
                      <View
                        style={{
                          flex: 1,
                          backgroundColor: bg,
                          borderRadius: radius.sm - 4,
                          padding: 4,
                          overflow: 'hidden',
                          opacity: item.visibility === 'personal' ? 0.92 : 1,
                        }}>
                        <Text
                          numberOfLines={single ? 3 : 4}
                          maxFontSizeMultiplier={1.2}
                          style={{
                            color: fg,
                            fontSize: single ? 13 : 11,
                            fontWeight: '700',
                          }}>
                          {item.title}
                        </Text>
                        {single && author ? (
                          <View
                            style={{
                              position: 'absolute',
                              right: 4,
                              bottom: 4,
                            }}>
                            <Avatar name={author.name} url={author.avatar} size={20} />
                          </View>
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })}
                {isToday && (
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      top: nowTop,
                      left: 0,
                      right: 0,
                      height: 2,
                      backgroundColor: c.accent,
                    }}
                  />
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

export function weekDays(anchor: Date, count: number, startOfWeekFn: (d: Date) => Date): Date[] {
  const first = count === 1 ? startOfDay(anchor) : startOfWeekFn(anchor);
  return Array.from({ length: count }, (_, i) => addDays(first, i));
}
