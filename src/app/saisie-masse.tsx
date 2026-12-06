import * as Haptics from 'expo-haptics';
import { useMemo, useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInUp, FadeOut } from 'react-native-reanimated';

import { MonthGrid } from '@/components/calendar/MonthGrid';
import { SwipePager } from '@/components/calendar/SwipePager';
import { useCalendarData, useMembers } from '@/components/calendar/useCalendar';
import { Icon } from '@/components/Icon';
import { Button } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Segmented';
import { SubScreen } from '@/components/ui/SubScreen';
import { Text } from '@/components/ui/Text';
import { bulkApplyShift, bulkDeleteShifts, shiftTemplates, workCategoryId } from '@/data/calendar';
import { useData } from '@/data/DataProvider';
import { useLiveQuery } from '@/data/hooks';
import type { CalendarEvent, EventCategory, ShiftTemplate } from '@/data/tables';
import { addDays, addMonths, capitalize, formatHour, monthGrid, MONTHS, startOfMonth, type DateKey } from '@/lib/dates';
import { readableTextOn } from '@/theme/contrast';
import { useColors } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';

type Mode = 'ajouter' | 'supprimer';

/**
 * Saisie en masse : choisir un créneau type, toucher plusieurs jours, valider.
 * Re-appliquer un autre créneau sur des jours déjà remplis les modifie ; le mode Supprimer les efface.
 */
export default function SaisieMasseScreen() {
  const c = useColors();
  const { width } = useWindowDimensions();
  const { store } = useData();
  const { meId } = useMembers();
  const templates = useLiveQuery<ShiftTemplate[]>(['shift_templates'], (s) => shiftTemplates(s), [], []);
  const [mode, setMode] = useState<Mode>('ajouter');
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [direction, setDirection] = useState<1 | -1>(1);
  const [days, setDays] = useState<Set<DateKey>>(new Set());
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const grid = monthGrid(month);
  const data = useCalendarData(grid[0], addDays(grid[41], 1));
  const template = templates.find((t) => t.id === templateId) ?? null;

  // Seuls mes créneaux de travail apparaissent dans la grille, colorés selon leur créneau type
  // (la grille colore par catégorie : on lui donne une « catégorie » par créneau type).
  const { byDay, categoryLike } = useMemo(() => {
    const map = new Map<DateKey, CalendarEvent[]>();
    for (const [k, list] of data.byDay) {
      const mine = list
        .filter((e) => e.shift_template_id && e.owner_id === meId)
        .map((e) => ({ ...e, category_id: `shift:${e.shift_template_id}` }));
      if (mine.length) map.set(k, mine);
    }
    const cats = new Map<string, EventCategory>();
    for (const t of templates) cats.set(`shift:${t.id}`, { id: `shift:${t.id}`, name: t.name, color: t.color } as EventCategory);
    return { byDay: map, categoryLike: cats };
  }, [data.byDay, meId, templates]);

  const toggle = (key: DateKey) => {
    setDone(null);
    setDays((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const shift = (dir: 1 | -1) => {
    setDirection(dir);
    setMonth((m) => addMonths(m, dir));
  };

  async function apply() {
    if (!meId || days.size === 0) return;
    setBusy(true);
    try {
      const list = [...days].sort();
      if (mode === 'ajouter' && template) {
        const res = await bulkApplyShift(store, { template, days: list, ownerId: meId, categoryId: await workCategoryId(store) });
        const parts = [];
        if (res.created) parts.push(`${res.created} créneau${res.created > 1 ? 'x' : ''} « ${template.name} » ajouté${res.created > 1 ? 's' : ''}`);
        if (res.updated) parts.push(`${res.updated} modifié${res.updated > 1 ? 's' : ''}`);
        setDone(parts.join(', ') + '.');
      } else if (mode === 'supprimer') {
        const res = await bulkDeleteShifts(store, { days: list, ownerId: meId, templateId });
        setDone(res.deleted ? `${res.deleted} créneau${res.deleted > 1 ? 'x' : ''} supprimé${res.deleted > 1 ? 's' : ''}.` : 'Aucun créneau sur ces jours.');
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setDays(new Set());
    } finally {
      setBusy(false);
    }
  }

  const cellHeight = Math.max(52, Math.min(70, ((width - spacing.lg * 2) / 7) * 1.05));
  const n = days.size;
  const actionLabel =
    mode === 'ajouter'
      ? template
        ? n
          ? `Poser « ${template.name} » sur ${n} jour${n > 1 ? 's' : ''}`
          : 'Touchez les jours voulus'
        : 'Choisissez un créneau'
      : n
        ? `Supprimer les créneaux de ${n} jour${n > 1 ? 's' : ''}`
        : 'Touchez les jours à vider';

  return (
    <SubScreen
      title="Saisie en masse"
      footer={
        <>
          {done ? (
            <Animated.View entering={FadeInUp} exiting={FadeOut} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, justifyContent: 'center' }}>
              <Icon name="check" color={c.success} size={18} />
              <Text tone="muted">{done}</Text>
            </Animated.View>
          ) : null}
          <Button
            title={actionLabel}
            kind={mode === 'supprimer' ? 'danger' : 'primary'}
            disabled={n === 0 || (mode === 'ajouter' && !template)}
            loading={busy}
            onPress={apply}
          />
        </>
      }>
      <Segmented
        options={[
          { value: 'ajouter', label: 'Ajouter / modifier' },
          { value: 'supprimer', label: 'Supprimer' },
        ]}
        value={mode}
        onChange={(m) => {
          setMode(m);
          setDone(null);
          if (m === 'supprimer') setTemplateId(null);
        }}
      />

      <View style={{ gap: spacing.sm }}>
        <Text variant="label">{mode === 'ajouter' ? '1. Créneau' : 'Créneau à supprimer'}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {mode === 'supprimer' && (
            <Chip label="Tous" selected={templateId === null} color={c.textMuted} onPress={() => setTemplateId(null)} />
          )}
          {templates.map((t) => (
            <Chip
              key={t.id}
              label={t.name}
              sub={`${formatHour(t.start_time)}–${formatHour(t.end_time)}`}
              color={t.color}
              selected={templateId === t.id}
              onPress={() => setTemplateId(t.id)}
            />
          ))}
        </View>
      </View>

      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text variant="label" style={{ flex: 1 }}>
            {mode === 'ajouter' ? '2. Jours' : 'Jours'} · {capitalize(MONTHS[month.getMonth()])} {month.getFullYear()}
          </Text>
          <Pressable onPress={() => shift(-1)} accessibilityRole="button" accessibilityLabel="Mois précédent" hitSlop={10}>
            <Icon name="chevron-left" color={c.text} />
          </Pressable>
          <Pressable onPress={() => shift(1)} accessibilityRole="button" accessibilityLabel="Mois suivant" hitSlop={10}>
            <Icon name="chevron-right" color={c.text} />
          </Pressable>
        </View>
        <SwipePager pageKey={String(month.getTime())} direction={direction} onSwipe={shift} style={{ height: cellHeight * 6 + 22 }}>
          <MonthGrid month={month} byDay={byDay} categoryById={categoryLike} multi={days} cellHeight={cellHeight} onPressDay={toggle} />
        </SwipePager>
        {n > 0 ? (
          <Pressable onPress={() => setDays(new Set())} accessibilityRole="button" style={{ alignSelf: 'flex-start' }}>
            <Text variant="caption" tone="primary" style={{ fontWeight: '700' }}>
              Désélectionner les {n} jours
            </Text>
          </Pressable>
        ) : (
          <Text variant="caption" tone="muted">
            Astuce : poser un autre créneau sur un jour déjà rempli le remplace.
          </Text>
        )}
      </View>
    </SubScreen>
  );
}

function Chip({ label, sub, color, selected, onPress }: { label: string; sub?: string; color: string; selected: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      style={{
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: radius.md,
        backgroundColor: selected ? color : c.surface,
        borderWidth: 2,
        borderColor: selected ? color : c.border,
        minWidth: 76,
      }}>
      <Text variant="label" style={{ color: selected ? readableTextOn(color) : c.text }}>
        {label}
      </Text>
      {sub ? (
        <Text variant="caption" style={{ color: selected ? readableTextOn(color) : c.textMuted }}>
          {sub}
        </Text>
      ) : null}
    </Pressable>
  );
}
