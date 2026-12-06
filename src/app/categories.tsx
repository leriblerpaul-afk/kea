import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { Icon } from '@/components/Icon';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { SubScreen } from '@/components/ui/SubScreen';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { categories } from '@/data/calendar';
import { useData } from '@/data/DataProvider';
import { useLiveQuery } from '@/data/hooks';
import type { EventCategory } from '@/data/tables';
import { newId } from '@/lib/id';
import { useColors } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/themes';

/** Catégories d'événements : renommer, recolorer, ajouter, supprimer. */
export default function CategoriesScreen() {
  const c = useColors();
  const { store } = useData();
  const list = useLiveQuery<EventCategory[]>(['event_categories'], (s) => categories(s), [], []);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ name: string; color: string }>({ name: '', color: '#4A6FA5' });

  const startEdit = (cat: EventCategory | null) => {
    setEditing(cat?.id ?? 'new');
    setDraft(cat ? { name: cat.name, color: cat.color } : { name: '', color: '#3498DB' });
  };

  async function save() {
    if (!draft.name.trim() || !editing) return;
    const id = editing === 'new' ? newId() : editing;
    await store.save('event_categories', [
      { id, name: draft.name.trim(), color: draft.color, ...(editing === 'new' ? { sort_order: list.length, is_default: false } : {}) },
    ]);
    setEditing(null);
  }

  function remove(cat: EventCategory) {
    Alert.alert(`Supprimer « ${cat.name} » ?`, 'Les événements de cette catégorie resteront, sans catégorie.', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: async () => {
          const evts = await store.query('events', 'category_id = ?', [cat.id]);
          if (evts.length) await store.save('events', evts.map((e) => ({ id: e.id, category_id: null })));
          await store.remove('event_categories', [cat.id]);
          setEditing(null);
        },
      },
    ]);
  }

  return (
    <SubScreen title="Catégories" right={<Button title="Ajouter" small kind="secondary" onPress={() => startEdit(null)} />}>
      {editing === 'new' && (
        <Animated.View entering={FadeIn}>
          <Editor draft={draft} setDraft={setDraft} onSave={save} onCancel={() => setEditing(null)} />
        </Animated.View>
      )}
      {list.map((cat) => (
        <Animated.View key={cat.id} layout={LinearTransition}>
          {editing === cat.id ? (
            <Editor draft={draft} setDraft={setDraft} onSave={save} onCancel={() => setEditing(null)} onDelete={() => remove(cat)} />
          ) : (
            <Pressable
              onPress={() => startEdit(cat)}
              accessibilityRole="button"
              accessibilityLabel={`Modifier ${cat.name}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: cat.color }} />
              <Text variant="label" style={{ flex: 1 }}>
                {cat.name}
              </Text>
              <Icon name="edit" color={c.textMuted} size={18} />
            </Pressable>
          )}
        </Animated.View>
      ))}
    </SubScreen>
  );
}

function Editor({
  draft,
  setDraft,
  onSave,
  onCancel,
  onDelete,
}: {
  draft: { name: string; color: string };
  setDraft: (d: { name: string; color: string }) => void;
  onSave: () => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  return (
    <Card style={{ gap: spacing.md }}>
      <TextField label="Nom" value={draft.name} onChangeText={(name) => setDraft({ ...draft, name })} maxLength={40} autoFocus />
      <ColorPicker value={draft.color} onChange={(color) => setDraft({ ...draft, color })} />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button title="Annuler" kind="secondary" onPress={onCancel} style={{ flex: 1 }} />
        <Button title="Enregistrer" onPress={onSave} disabled={!draft.name.trim()} style={{ flex: 1 }} />
      </View>
      {onDelete ? <Button title="Supprimer la catégorie" kind="ghost" onPress={onDelete} /> : null}
    </Card>
  );
}
