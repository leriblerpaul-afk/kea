import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SubScreen } from '@/components/ui/SubScreen';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { useData } from '@/data/DataProvider';
import { useLiveQuery } from '@/data/hooks';
import type { Wish } from '@/data/tables';
import { sharedCategories, type SharedCategory } from '@/data/categories';
import { linkedEvents } from '@/data/wishes';
import { formatLongDate, fromKey } from '@/lib/dates';
import { newId } from '@/lib/id';
import { readableTextOn } from '@/theme/contrast';
import { useColors } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';
import { Alert } from '@/lib/alert';

const BUDGETS = [
  { value: null, label: '—', hint: 'Non précisé' },
  { value: 1, label: '€', hint: 'Petit budget' },
  { value: 2, label: '€€', hint: 'Budget moyen' },
  { value: 3, label: '€€€', hint: 'Budget élevé' },
  { value: 4, label: '€€€€', hint: 'Gros budget' },
];

/** Ajout ou modification d'une envie. */
export default function EnvieScreen() {
  const c = useColors();
  const { store } = useData();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const cats = useLiveQuery<SharedCategory[]>(['wish_categories', 'event_categories'], async (s) => (await sharedCategories(s)).filter((x) => x.inWishes), [], []);
  const [wish, setWish] = useState<Wish | null>(null);
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [budget, setBudget] = useState<number | null>(null);
  const [favorite, setFavorite] = useState(false);

  useEffect(() => {
    if (!id) return;
    store.get('wishes', id).then((w) => {
      if (!w) return router.back();
      const x = w as Wish;
      setWish(x);
      setTitle(x.title);
      setCategoryId(x.category_id);
      setDescription(x.description ?? '');
      setLocation(x.location ?? '');
      setBudget(x.budget);
      setFavorite(x.is_favorite);
    });
  }, [id, store]);

  async function save() {
    if (!title.trim()) return;
    await store.save('wishes', [
      {
        id: wish?.id ?? newId(),
        title: title.trim(),
        category_id: categoryId,
        description: description.trim() || null,
        location: location.trim() || null,
        budget,
        is_favorite: favorite,
        ...(wish ? {} : { status: 'todo' }),
      },
    ]);
    // Les événements liés suivent le nouveau nom et la nouvelle catégorie.
    if (wish && (wish.title !== title.trim() || wish.category_id !== categoryId)) {
      const events = await linkedEvents(store, wish.id);
      const calendarCat = categoryId && (await store.query('event_categories', 'id = ?', [categoryId])).length ? categoryId : null;
      const patches = events
        .map((e) => ({
          id: e.id,
          ...(e.title === wish.title ? { title: title.trim() } : {}),
          ...(e.category_id === wish.category_id ? { category_id: calendarCat } : {}),
        }))
        .filter((p) => Object.keys(p).length > 1);
      if (patches.length) await store.save('events', patches);
    }
    router.back();
  }

  function remove() {
    if (!wish) return;
    Alert.alert(`Supprimer « ${wish.title} » ?`, 'Elle disparaîtra de la liste sur les deux téléphones.', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: async () => {
          await store.remove('wishes', [wish.id]);
          router.back();
        },
      },
    ]);
  }

  return (
    <SubScreen
      title={id ? "Modifier l'envie" : 'Nouvelle envie'}
      right={
        <Pressable onPress={() => setFavorite((f) => !f)} accessibilityRole="button" accessibilityLabel={favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'} hitSlop={10}>
          <Icon name={favorite ? 'heart' : 'heart-outline'} color={favorite ? c.accent : c.textMuted} size={28} />
        </Pressable>
      }
      footer={
        <>
          <Button title={id ? 'Enregistrer' : 'Ajouter à la liste'} onPress={save} disabled={!title.trim()} />
          {wish ? <Button title="Supprimer" kind="ghost" onPress={remove} /> : null}
        </>
      }>
      {wish?.status === 'done' && wish.done_on ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Icon name="check" color={c.success} />
          <Text style={{ flex: 1 }}>Aventure vécue le {formatLongDate(fromKey(wish.done_on))}</Text>
        </Card>
      ) : null}

      <TextField label="Titre" value={title} onChangeText={setTitle} autoFocus={!id} maxLength={120} placeholder="Ex. Pique-nique au lac de Vouglans" />

      <View style={{ gap: spacing.sm }}>
        <Text variant="label">Catégorie</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {cats.map((x) => {
            const sel = x.id === categoryId;
            return (
              <Pressable
                key={x.id}
                onPress={() => setCategoryId(sel ? null : x.id)}
                accessibilityRole="radio"
                accessibilityState={{ checked: sel }}
                style={{
                  paddingHorizontal: spacing.md,
                  paddingVertical: 8,
                  borderRadius: radius.pill,
                  backgroundColor: sel ? x.color : c.surface,
                  borderWidth: 1,
                  borderColor: sel ? x.color : c.border,
                }}>
                <Text variant="caption" style={{ fontWeight: '600', color: sel ? readableTextOn(x.color) : c.text }}>
                  {x.emoji} {x.name}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => router.push('/categories')}
            accessibilityRole="button"
            accessibilityLabel="Gérer les catégories"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: spacing.md, paddingVertical: 8, borderRadius: radius.pill, borderWidth: 1, borderStyle: 'dashed', borderColor: c.border }}>
            <Icon name="edit" size={14} color={c.textMuted} />
            <Text variant="caption" tone="muted" style={{ fontWeight: '600' }}>
              Gérer
            </Text>
          </Pressable>
        </View>
      </View>

      <TextField label="Description" value={description} onChangeText={setDescription} multiline placeholder="Une idée, un lien, un souvenir d'enfance…" style={{ minHeight: 90, textAlignVertical: 'top' }} />
      <TextField label="Lieu (optionnel)" value={location} onChangeText={setLocation} placeholder="Ex. Besançon" />

      <View style={{ gap: spacing.sm }}>
        <Text variant="label">Budget estimé</Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm }} accessibilityRole="radiogroup">
          {BUDGETS.map((b) => {
            const sel = b.value === budget;
            return (
              <Pressable
                key={b.label}
                onPress={() => setBudget(b.value)}
                accessibilityRole="radio"
                accessibilityLabel={b.hint}
                accessibilityState={{ checked: sel }}
                style={{
                  flex: 1,
                  alignItems: 'center',
                  paddingVertical: spacing.md,
                  borderRadius: radius.md,
                  backgroundColor: sel ? c.accent : c.surface,
                  borderWidth: 1,
                  borderColor: sel ? c.accent : c.border,
                }}>
                <Text variant="label" style={{ color: sel ? c.onAccent : c.text }}>
                  {b.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {wish && wish.status === 'todo' ? (
        <Button title="On l'a fait !" kind="accent" onPress={() => router.replace({ pathname: '/envie-faite', params: { id: wish.id } })} />
      ) : null}
    </SubScreen>
  );
}
