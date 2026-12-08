import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { Icon } from '@/components/Icon';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { SubScreen } from '@/components/ui/SubScreen';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { removeSharedCategory, saveSharedCategory, sharedCategories, type SharedCategory } from '@/data/categories';
import { useData } from '@/data/DataProvider';
import { useLiveQuery } from '@/data/hooks';
import { useColors } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';
import { Alert } from '@/lib/alert';

const EMOJIS = ['✨', '✈️', '🌲', '🧗', '🍽️', '🏛️', '🛋️', '🎨', '🎉', '💞', '🏖️', '🎬', '🎶', '⚽', '🐾', '🏡', '🚲', '📚'];

interface Draft {
  name: string;
  emoji: string;
  color: string;
  inWishes: boolean;
}

/** Catégories communes au calendrier et aux 10 000 choses : renommer, recolorer, ajouter, supprimer. */
export default function CategoriesScreen() {
  const c = useColors();
  const { store } = useData();
  const list = useLiveQuery<SharedCategory[]>(['event_categories', 'wish_categories'], (s) => sharedCategories(s), [], []);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>({ name: '', emoji: '✨', color: '#3498DB', inWishes: true });

  const startEdit = (cat: SharedCategory | null) => {
    setEditing(cat?.id ?? 'new');
    setDraft(cat ? { name: cat.name, emoji: cat.emoji ?? '✨', color: cat.color, inWishes: cat.inWishes } : { name: '', emoji: '✨', color: '#3498DB', inWishes: true });
  };

  async function save() {
    if (!draft.name.trim() || !editing) return;
    const isNew = editing === 'new';
    await saveSharedCategory(store, {
      id: isNew ? undefined : editing,
      name: draft.name,
      emoji: draft.inWishes ? draft.emoji : null,
      color: draft.color,
      sortOrder: isNew ? list.length + 1 : undefined,
    });
    setEditing(null);
  }

  function remove(cat: SharedCategory) {
    Alert.alert(`Supprimer « ${cat.name} » ?`, 'Les événements et les envies de cette catégorie restent, sans catégorie.', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: async () => {
          await removeSharedCategory(store, cat.id);
          setEditing(null);
        },
      },
    ]);
  }

  const editor = (cat: SharedCategory | null) => (
    <Card style={{ gap: spacing.md }}>
      <TextField label="Nom" value={draft.name} onChangeText={(name) => setDraft({ ...draft, name })} maxLength={40} autoFocus={!cat} />
      {draft.inWishes ? (
        <View style={{ gap: spacing.sm }}>
          <Text variant="label">Emoji</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {EMOJIS.map((e) => {
              const sel = e === draft.emoji;
              return (
                <Pressable
                  key={e}
                  onPress={() => setDraft({ ...draft, emoji: e })}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: sel }}
                  accessibilityLabel={`Emoji ${e}`}
                  style={{ width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: sel ? c.surfaceAlt : 'transparent', borderWidth: sel ? 2 : 1, borderColor: sel ? c.primary : c.border }}>
                  <Text style={{ fontSize: 20 }}>{e}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
      <ColorPicker value={draft.color} onChange={(color) => setDraft({ ...draft, color })} />
      {!cat?.inWishes ? (
        <Pressable
          onPress={() => setDraft({ ...draft, inWishes: !draft.inWishes })}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: draft.inWishes }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: draft.inWishes ? c.primary : c.textMuted, backgroundColor: draft.inWishes ? c.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
            {draft.inWishes ? <Icon name="check" size={14} color={c.onPrimary} strokeWidth={3} /> : null}
          </View>
          <Text style={{ flex: 1 }}>Aussi dans les 10 000 choses</Text>
        </Pressable>
      ) : null}
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button title="Annuler" kind="secondary" onPress={() => setEditing(null)} style={{ flex: 1 }} />
        <Button title="Enregistrer" onPress={save} disabled={!draft.name.trim()} style={{ flex: 1 }} />
      </View>
      {cat ? <Button title="Supprimer la catégorie" kind="ghost" onPress={() => remove(cat)} /> : null}
    </Card>
  );

  return (
    <SubScreen title="Catégories" right={<Button title="Ajouter" small kind="secondary" onPress={() => startEdit(null)} />}>
      <Text tone="muted">Les mêmes catégories pour le calendrier et les 10 000 choses. Une envie ajoutée au calendrier garde sa catégorie et sa couleur.</Text>
      {editing === 'new' && <Animated.View entering={FadeIn}>{editor(null)}</Animated.View>}
      {list.map((cat) => (
        <Animated.View key={cat.id} layout={LinearTransition}>
          {editing === cat.id ? (
            editor(cat)
          ) : (
            <Pressable
              onPress={() => startEdit(cat)}
              accessibilityRole="button"
              accessibilityLabel={`Modifier ${cat.name}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
              <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: cat.color, alignItems: 'center', justifyContent: 'center' }}>
                {cat.emoji ? <Text style={{ fontSize: 16 }}>{cat.emoji}</Text> : null}
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="label">{cat.name}</Text>
                {!cat.inWishes ? (
                  <Text variant="caption" tone="muted">
                    Calendrier seulement
                  </Text>
                ) : null}
              </View>
              <Icon name="edit" color={c.textMuted} size={18} />
            </Pressable>
          )}
        </Animated.View>
      ))}
    </SubScreen>
  );
}
