import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EventCard } from '@/components/calendar/EventCard';
import { MonthGrid } from '@/components/calendar/MonthGrid';
import { SwipePager } from '@/components/calendar/SwipePager';
import { TimeGrid, weekDays } from '@/components/calendar/TimeGrid';
import { useCalendarData, useMembers, type CalendarView } from '@/components/calendar/useCalendar';
import { YearView } from '@/components/calendar/YearView';
import { Icon } from '@/components/Icon';
import { MedBanner } from '@/components/MedBanner';
import { SyncBadge } from '@/components/SyncBadge';
import { TAB_BAR_SPACE } from '@/components/TabBar';
import { EmptyState } from '@/components/ui/EmptyState';
import { Segmented } from '@/components/ui/Segmented';
import { Text } from '@/components/ui/Text';
import {
  addDays,
  addMonths,
  addYears,
  capitalize,
  formatLongDate,
  fromKey,
  isoWeek,
  monthGrid,
  MONTHS,
  startOfDay,
  startOfWeek,
  toKey,
  type DateKey,
} from '@/lib/dates';
import { useColors } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';

const VIEWS: { value: CalendarView; label: string }[] = [
  { value: 'jour', label: 'Jour' },
  { value: 'semaine', label: 'Semaine' },
  { value: 'mois', label: 'Mois' },
  { value: 'annee', label: 'Année' },
];

function periodRange(view: CalendarView, anchor: Date): { from: Date; to: Date } {
  switch (view) {
    case 'jour':
      return { from: startOfDay(anchor), to: addDays(startOfDay(anchor), 1) };
    case 'semaine': {
      const from = startOfWeek(anchor);
      return { from, to: addDays(from, 7) };
    }
    case 'mois': {
      const grid = monthGrid(anchor);
      return { from: grid[0], to: addDays(grid[41], 1) };
    }
    case 'annee':
      return { from: new Date(anchor.getFullYear(), 0, 1), to: new Date(anchor.getFullYear() + 1, 0, 1) };
  }
}

function periodTitle(view: CalendarView, anchor: Date): string {
  switch (view) {
    case 'jour':
      return capitalize(formatLongDate(anchor));
    case 'semaine': {
      const from = startOfWeek(anchor);
      const to = addDays(from, 6);
      const sameMonth = from.getMonth() === to.getMonth();
      return `Semaine ${isoWeek(anchor)} · ${from.getDate()}${sameMonth ? '' : ` ${MONTHS[from.getMonth()].slice(0, 4)}.`} – ${to.getDate()} ${MONTHS[to.getMonth()]}`;
    }
    case 'mois':
      return `${capitalize(MONTHS[anchor.getMonth()])} ${anchor.getFullYear()}`;
    case 'annee':
      return String(anchor.getFullYear());
  }
}

export default function CalendrierScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [view, setView] = useState<CalendarView>('mois');
  const [anchor, setAnchor] = useState(() => startOfDay(new Date()));
  const [selected, setSelected] = useState<DateKey>(() => toKey(new Date()));
  const [direction, setDirection] = useState<1 | -1>(1);

  const { from, to } = useMemo(() => periodRange(view, anchor), [view, anchor]);
  const data = useCalendarData(from, to);
  const { map: members } = useMembers();

  const shift = useCallback(
    (dir: 1 | -1) => {
      setDirection(dir);
      const a = anchor;
      const next =
        view === 'jour' ? addDays(a, dir) : view === 'semaine' ? addDays(a, 7 * dir) : view === 'mois' ? addMonths(a, dir) : addYears(a, dir);
      setAnchor(next);
      if (view === 'jour' || view === 'semaine') setSelected(toKey(next));
      if (view === 'mois') setSelected(toKey(new Date(next.getFullYear(), next.getMonth(), 1)));
    },
    [view, anchor],
  );

  const goToday = () => {
    const today = startOfDay(new Date());
    setDirection(today > anchor ? 1 : -1);
    setAnchor(today);
    setSelected(toKey(today));
  };

  const openNew = (day?: Date, hour?: number) =>
    router.push({ pathname: '/evenement', params: { date: toKey(day ?? fromKey(selected)), ...(hour !== undefined ? { hour: String(hour) } : {}) } });
  const openEvent = (id: string) => router.push({ pathname: '/evenement', params: { id } });

  const pageKey = `${view}-${toKey(view === 'mois' ? new Date(anchor.getFullYear(), anchor.getMonth(), 1) : anchor)}`;
  const cellHeight = Math.max(58, Math.min(78, (width - spacing.lg * 2) / 7 * 1.15));
  const gridHeight = cellHeight * 6 + 22;
  const selectedDate = fromKey(selected);
  const selectedEvents = data.byDay.get(selected) ?? [];
  const bottom = TAB_BAR_SPACE + spacing.lg;

  return (
    <View style={{ flex: 1, backgroundColor: c.background, paddingTop: insets.top + spacing.md }}>
      {/* En-tête */}
      <View style={{ paddingHorizontal: spacing.lg, gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Pressable onPress={() => shift(-1)} accessibilityRole="button" accessibilityLabel="Période précédente" hitSlop={12}>
            <Icon name="chevron-left" color={c.textMuted} />
          </Pressable>
          <Animated.View key={pageKey} entering={FadeIn.duration(200)} exiting={FadeOut.duration(100)} style={{ flex: 1 }}>
            <Text variant={view === 'jour' || view === 'semaine' ? 'subheading' : 'heading'} numberOfLines={1} accessibilityRole="header">
              {periodTitle(view, anchor)}
            </Text>
          </Animated.View>
          <Pressable onPress={() => shift(1)} accessibilityRole="button" accessibilityLabel="Période suivante" hitSlop={12}>
            <Icon name="chevron-right" color={c.textMuted} />
          </Pressable>
          <Pressable
            onPress={goToday}
            accessibilityRole="button"
            accessibilityLabel="Revenir à aujourd'hui"
            style={{ paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: c.surfaceAlt }}>
            <Text variant="caption" style={{ fontWeight: '700' }}>
              Auj.
            </Text>
          </Pressable>
        </View>
        <Segmented options={VIEWS} value={view} onChange={setView} accessibilityLabel="Vue du calendrier" />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 26 }}>
          <SyncBadge />
          <Pressable
            onPress={() => router.push('/saisie-masse')}
            accessibilityRole="button"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 'auto' }}>
            <Icon name="clock" size={16} color={c.primary} />
            <Text variant="caption" tone="primary" style={{ fontWeight: '700' }}>
              Saisie en masse
            </Text>
          </Pressable>
        </View>
        <MedBanner />
      </View>

      {/* Contenu */}
      <Animated.View key={view} entering={FadeIn.duration(250)} style={{ flex: 1, marginTop: spacing.sm }}>
        {view === 'mois' && (
          <ScrollView contentContainerStyle={{ paddingBottom: bottom }} showsVerticalScrollIndicator={false}>
            <SwipePager pageKey={pageKey} direction={direction} onSwipe={shift} style={{ height: gridHeight, marginHorizontal: spacing.sm }}>
              <MonthGrid
                month={anchor}
                byDay={data.byDay}
                categoryById={data.categoryById}
                selectedKey={selected}
                cellHeight={cellHeight}
                onPressDay={(key) => {
                  const d = fromKey(key);
                  if (d.getMonth() !== anchor.getMonth()) {
                    setDirection(d > anchor ? 1 : -1);
                    setAnchor(d);
                  }
                  setSelected(key);
                }}
                onLongPressDay={(key) => openNew(fromKey(key))}
              />
            </SwipePager>
            <View style={{ paddingHorizontal: spacing.lg, gap: spacing.sm, marginTop: spacing.md }}>
              <Pressable
                onPress={() => {
                  setView('jour');
                  setAnchor(selectedDate);
                }}
                accessibilityRole="button"
                accessibilityHint="Ouvre la vue jour">
                <Text variant="subheading">{capitalize(formatLongDate(selectedDate))}</Text>
              </Pressable>
              {selectedEvents.length === 0 ? (
                <Text tone="muted">Rien de prévu. Touchez + pour ajouter un événement.</Text>
              ) : (
                selectedEvents.map((e, i) => (
                  <EventCard
                    key={e.id}
                    event={e}
                    day={selectedDate}
                    index={i}
                    categoryById={data.categoryById}
                    author={e.created_by ? members.get(e.created_by) : undefined}
                    onPress={() => openEvent(e.id)}
                  />
                ))
              )}
            </View>
          </ScrollView>
        )}

        {(view === 'semaine' || view === 'jour') && (
          <SwipePager pageKey={pageKey} direction={direction} onSwipe={shift} style={{ flex: 1, marginHorizontal: spacing.sm }}>
            <TimeGrid
              days={weekDays(anchor, view === 'jour' ? 1 : 7, startOfWeek)}
              byDay={data.byDay}
              categoryById={data.categoryById}
              members={members}
              onPressEvent={(e) => openEvent(e.id)}
              onPressSlot={(d, h) => openNew(d, h)}
              onPressDayHeader={(d) => {
                setView('jour');
                setAnchor(d);
                setSelected(toKey(d));
              }}
              bottomInset={bottom}
            />
          </SwipePager>
        )}

        {view === 'annee' && (
          <SwipePager pageKey={pageKey} direction={direction} onSwipe={shift} style={{ flex: 1, marginHorizontal: spacing.lg }}>
            {data.events.length === 0 ? (
              <EmptyState title={`Aucun événement en ${anchor.getFullYear()}`} message="Les jours occupés apparaîtront ici." />
            ) : (
              <YearView
                year={anchor.getFullYear()}
                byDay={data.byDay}
                bottomInset={bottom}
                onPressMonth={(m) => {
                  setAnchor(m);
                  setSelected(toKey(m));
                  setView('mois');
                }}
              />
            )}
          </SwipePager>
        )}
      </Animated.View>

      {/* Bouton + */}
      <Pressable
        onPress={() => openNew()}
        accessibilityRole="button"
        accessibilityLabel="Nouvel événement"
        style={({ pressed }) => ({
          position: 'absolute',
          right: spacing.xl,
          bottom: TAB_BAR_SPACE + spacing.sm,
          width: 58,
          height: 58,
          borderRadius: 29,
          backgroundColor: c.accent,
          alignItems: 'center',
          justifyContent: 'center',
          transform: [{ scale: pressed ? 0.94 : 1 }],
          shadowColor: c.shadow,
          shadowOpacity: 0.25,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 6 },
          elevation: 6,
        })}>
        <Icon name="plus" color={c.onAccent} size={28} strokeWidth={2.6} />
      </Pressable>
    </View>
  );
}
