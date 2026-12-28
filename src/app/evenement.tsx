import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EcheanceTahiti } from '@/components/calendar/EcheanceTahiti';
import { useMembers } from '@/components/calendar/useCalendar';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { ReminderPicker } from '@/components/ReminderPicker';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DateTimeField } from '@/components/ui/DateTimeField';
import { Segmented } from '@/components/ui/Segmented';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { sharedCategories, type SharedCategory } from '@/data/categories';
import { useData } from '@/data/DataProvider';
import { useLiveQuery } from '@/data/hooks';
import type { CalendarEvent, Wish } from '@/data/tables';
import { allWishes, markWishDone } from '@/data/wishes';
import { addDays, allDayRange, formatLongDate, fromKey, startOfDay, toKey } from '@/lib/dates';
import { newId } from '@/lib/id';
import { getDefaultReminders } from '@/lib/reminderPrefs';
import { parseReminders, serializeReminders } from '@/lib/reminders';
import { isTahiti } from '@/lib/tahiti';
import { readableTextOn } from '@/theme/contrast';
import { useColors } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';
import { Alert } from '@/lib/alert';

function withTime(day: Date, from: Date): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), from.getHours(), from.getMinutes());
}

export default function EvenementScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { store } = useData();
  const { map: members, meId } = useMembers();
  const params = useLocalSearchParams<{ id?: string; date?: string; hour?: string }>();
  const editingId = params.id;

  const cats = useLiveQuery<SharedCategory[]>(['event_categories', 'wish_categories'], async (s) => (await sharedCategories(s)).filter((x) => x.inCalendar), [], []);
  const wishes = useLiveQuery<Wish[]>(['wishes'], (s) => allWishes(s), [], []);

  const initialDay = params.date ? fromKey(params.date) : startOfDay(new Date());
  const initialHour = params.hour ? Number(params.hour) : 9;
  const [loaded, setLoaded] = useState(!editingId);
  const [original, setOriginal] = useState<CalendarEvent | null>(null);
  const [title, setTitle] = useState('');
  const [allDay, setAllDay] = useState(false);
  const [start, setStart] = useState(() => new Date(initialDay.getFullYear(), initialDay.getMonth(), initialDay.getDate(), initialHour));
  const [end, setEnd] = useState(() => new Date(initialDay.getFullYear(), initialDay.getMonth(), initialDay.getDate(), initialHour + 1));
  // undefined = pas encore choisie : celle de l'envie liée, sinon aucune
  const [categoryChoice, setCategoryId] = useState<string | null | undefined>(undefined);
  const [visibility, setVisibility] = useState<'shared' | 'personal'>('shared');
  const [notes, setNotes] = useState('');
  const [reminders, setReminders] = useState<number[]>(() => (editingId ? [] : getDefaultReminders()));
  const [wishId, setWishId] = useState<string | null>(null);
  const [wishSearch, setWishSearch] = useState('');
  const [showWishes, setShowWishes] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editingId) return;
    store.get('events', editingId).then((e) => {
      if (!e) return router.back();
      const ev = e as CalendarEvent;
      setOriginal(ev);
      setTitle(ev.title);
      setAllDay(ev.all_day);
      setStart(new Date(ev.start_at));
      // Toute la journée : la fin stockée est le minuit du lendemain → on affiche le dernier jour.
      setEnd(ev.all_day ? addDays(new Date(ev.end_at), -1) : new Date(ev.end_at));
      setCategoryId(ev.category_id);
      setVisibility(ev.visibility);
      setNotes(ev.notes ?? '');
      setReminders(parseReminders(ev.reminders));
      setWishId(ev.wish_id);
      setLoaded(true);
    });
  }, [editingId, store]);

  const linkedWish = wishes.find((w) => w.id === wishId) ?? null;
  const wishCategory = linkedWish?.category_id && cats.some((x) => x.id === linkedWish.category_id) ? linkedWish.category_id : null;
  const categoryId = categoryChoice !== undefined ? categoryChoice : wishCategory;
  const [openedAt] = useState(() => Date.now());
  const isFuture = (allDay ? startOfDay(end).getTime() + 86_400_000 : end.getTime()) > openedAt;
  const filteredWishes = useMemo(() => {
    const q = wishSearch.trim().toLowerCase();
    return wishes.filter((w) => !q || w.title.toLowerCase().includes(q)).slice(0, 30);
  }, [wishes, wishSearch]);

  const invalid = !title.trim() || (allDay ? startOfDay(end) < startOfDay(start) : end <= start);

  async function save() {
    if (invalid) return;
    setSaving(true);
    try {
      const range = allDay ? allDayRange(start, end) : { start, end };
      const id = editingId ?? newId();
      await store.save('events', [
        {
          id,
          title: title.trim(),
          notes: notes.trim() || null,
          start_at: range.start.toISOString(),
          end_at: range.end.toISOString(),
          all_day: allDay,
          category_id: categoryId,
          visibility,
          owner_id: original?.owner_id ?? meId,
          wish_id: wishId,
          reminders: serializeReminders(reminders),
          // modifier à la main un créneau le détache de son lot
          batch_id: original?.batch_id && original.start_at !== range.start.toISOString() ? null : original?.batch_id ?? null,
        },
      ]);
      // Lier à une envie la marque « faite » à la date de l'événement, une fois cette date passée
      if (linkedWish) {
        await markWishDone(store, { wish: linkedWish, day: toKey(range.start), existingEventId: id, planned: range.end.getTime() > Date.now() });
      }
      router.back();
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete() {
    if (!original) return;
    const removeOne = async () => {
      await store.remove('events', [original.id]);
      router.back();
    };
    if (original.batch_id && !isTahiti(original)) {
      Alert.alert('Supprimer ce créneau ?', 'Il fait partie d’une saisie en masse.', [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Ce créneau seulement', style: 'destructive', onPress: removeOne },
        {
          text: 'Tout le lot',
          style: 'destructive',
          onPress: async () => {
            const lot = await store.query('events', 'batch_id = ?', [original.batch_id]);
            await store.remove('events', lot.map((e) => e.id));
            router.back();
          },
        },
      ]);
    } else {
      Alert.alert('Supprimer cet événement ?', original.title, [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Supprimer', style: 'destructive', onPress: removeOne },
      ]);
    }
  }

  if (!loaded) return <View style={{ flex: 1, backgroundColor: c.background }} />;
  if (original && isTahiti(original)) return <EcheanceTahiti event={original} onRemove={confirmDelete} />;
  const author = original?.created_by ? members.get(original.created_by) : meId ? members.get(meId) : undefined;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* barre du haut */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingTop: (Platform.OS === 'ios' ? spacing.md : insets.top + spacing.sm),
          paddingHorizontal: spacing.lg,
          paddingBottom: spacing.sm,
        }}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" hitSlop={10}>
          <Text tone="primary">Annuler</Text>
        </Pressable>
        <Text variant="subheading" center style={{ flex: 1 }} accessibilityRole="header">
          {editingId ? 'Modifier' : 'Nouvel événement'}
        </Text>
        <Pressable onPress={save} disabled={invalid || saving} accessibilityRole="button" hitSlop={10}>
          <Text tone="primary" style={{ fontWeight: '700', opacity: invalid ? 0.4 : 1 }}>
            Enregistrer
          </Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xxl }} keyboardShouldPersistTaps="handled">
        <TextField placeholder="Titre" value={title} onChangeText={setTitle} autoFocus={!editingId} maxLength={120} style={{ fontSize: 20, fontWeight: '600' }} accessibilityLabel="Titre" />

        <Card style={{ gap: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="label">Toute la journée</Text>
            <Switch value={allDay} onValueChange={setAllDay} trackColor={{ true: c.primary, false: c.border }} accessibilityLabel="Toute la journée" />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, flexWrap: 'wrap' }}>
            <Text tone="muted">Début</Text>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <DateTimeField
                mode="date"
                label="Date de début"
                value={start}
                onChange={(d) => {
                  const nextStart = withTime(d, start);
                  const delta = nextStart.getTime() - start.getTime();
                  setStart(nextStart);
                  setEnd(new Date(end.getTime() + delta));
                }}
              />
              {!allDay && <DateTimeField mode="time" label="Heure de début" value={start} onChange={(d) => {
                const delta = d.getTime() - start.getTime();
                setStart(d);
                setEnd(new Date(end.getTime() + delta));
              }} />}
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, flexWrap: 'wrap' }}>
            <Text tone="muted">Fin</Text>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <DateTimeField mode="date" label="Date de fin" value={end} minimumDate={startOfDay(start)} onChange={(d) => setEnd(withTime(d, end))} />
              {!allDay && <DateTimeField mode="time" label="Heure de fin" value={end} onChange={setEnd} />}
            </View>
          </View>
          {invalid && title.trim() ? (
            <Text variant="caption" tone="danger">
              La fin doit être après le début.
            </Text>
          ) : null}
        </Card>

        <Card style={{ gap: spacing.md }}>
          <Text variant="label">Catégorie</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {[{ id: null, name: 'Aucune', emoji: null, color: c.textMuted } as const, ...cats].map((cat) => {
              const sel = cat.id === categoryId;
              return (
                <Pressable
                  key={cat.id ?? 'none'}
                  onPress={() => setCategoryId(cat.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: sel }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    paddingHorizontal: spacing.md,
                    paddingVertical: 8,
                    borderRadius: radius.pill,
                    backgroundColor: sel ? cat.color : c.surfaceAlt,
                  }}>
                  {!sel && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: cat.color }} />}
                  <Text variant="caption" style={{ fontWeight: '600', color: sel ? readableTextOn(cat.color) : c.text }}>
                    {cat.emoji ? `${cat.emoji} ` : ''}
                    {cat.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text variant="label">Pour qui ?</Text>
          <Segmented
            options={[
              { value: 'shared', label: 'Commun' },
              { value: 'personal', label: 'Perso' },
            ]}
            value={visibility}
            onChange={setVisibility}
          />
        </Card>

        <Card style={{ gap: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Icon name="link" color={c.primary} size={20} />
            <Text variant="label" style={{ flex: 1 }}>
              Envie de la liste
            </Text>
            {linkedWish ? (
              <Pressable onPress={() => setWishId(null)} accessibilityRole="button" accessibilityLabel="Retirer le lien">
                <Icon name="close" color={c.textMuted} size={18} />
              </Pressable>
            ) : null}
          </View>
          {linkedWish ? (
            <Text>
              {linkedWish.title}
              <Text tone="muted" variant="caption">
                {isFuture ? `  sera cochée « faite » une fois le ${formatLongDate(start)} passé` : `  sera cochée « faite » le ${formatLongDate(start)}`}
              </Text>
            </Text>
          ) : showWishes ? (
            <View style={{ gap: spacing.sm }}>
              <TextField placeholder="Rechercher une envie" value={wishSearch} onChangeText={setWishSearch} />
              {filteredWishes.map((w) => (
                <Pressable
                  key={w.id}
                  onPress={() => {
                    setWishId(w.id);
                    if (!title.trim()) setTitle(w.title);
                    setShowWishes(false);
                  }}
                  accessibilityRole="button"
                  style={{ paddingVertical: 8, borderBottomWidth: 1, borderColor: c.border }}>
                  <Text>
                    {w.title}
                    {w.status === 'done' ? <Text tone="muted"> · déjà faite</Text> : null}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <Button title="Lier à une envie" kind="secondary" small onPress={() => setShowWishes(true)} />
          )}
        </Card>

        <Card style={{ gap: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Icon name="bell" color={c.primary} size={20} />
            <Text variant="label" style={{ flex: 1 }}>
              Rappels
            </Text>
            <Text variant="caption" tone="muted">
              {visibility === 'personal' ? 'pour toi seulement' : 'pour vous deux'}
            </Text>
          </View>
          <ReminderPicker value={reminders} onChange={setReminders} allDay={allDay} />
        </Card>

        <TextField label="Notes" value={notes} onChangeText={setNotes} multiline style={{ minHeight: 90, textAlignVertical: 'top' }} />

        {author ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Avatar name={author.name} url={author.avatar} size={24} />
            <Text variant="caption" tone="muted">
              {original ? `Ajouté par ${author.name}` : `Sera ajouté par ${author.name}`}
            </Text>
          </View>
        ) : null}

        <Button title={editingId ? 'Enregistrer' : 'Ajouter au calendrier'} onPress={save} disabled={invalid} loading={saving} />
        {original ? <Button title="Supprimer" kind="ghost" onPress={confirmDelete} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
