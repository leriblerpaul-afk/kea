import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { Icon } from '@/components/Icon';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { DateTimeField } from '@/components/ui/DateTimeField';
import { SubScreen } from '@/components/ui/SubScreen';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { reflowTemplateEvents, shiftTemplates } from '@/data/calendar';
import { useData } from '@/data/DataProvider';
import { useLiveQuery } from '@/data/hooks';
import type { ShiftTemplate } from '@/data/tables';
import { atTime, formatHour, formatTime } from '@/lib/dates';
import { newId } from '@/lib/id';
import { useColors } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/themes';
import { Alert } from '@/lib/alert';

interface Draft {
  name: string;
  start: string; // HH:MM
  end: string;
  color: string;
}

const toDate = (hhmm: string) => atTime(new Date(2000, 0, 1), hhmm);
const short = (t: string) => t.slice(0, 5);

/** Créneaux types de travail (Matin, Journée, Soir, Nuit…) avec leurs heures. */
export default function CreneauxScreen() {
  const c = useColors();
  const { store } = useData();
  const list = useLiveQuery<ShiftTemplate[]>(['shift_templates'], (s) => shiftTemplates(s), [], []);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>({ name: '', start: '09:00', end: '17:00', color: '#4A6FA5' });

  const startEdit = (t: ShiftTemplate | null) => {
    setEditing(t?.id ?? 'new');
    setDraft(t ? { name: t.name, start: short(t.start_time), end: short(t.end_time), color: t.color } : { name: '', start: '09:00', end: '17:00', color: '#4A6FA5' });
  };

  async function save() {
    if (!editing || !draft.name.trim()) return;
    const isNew = editing === 'new';
    const previous = list.find((t) => t.id === editing);
    const id = isNew ? newId() : editing;
    const patch = { id, name: draft.name.trim(), start_time: `${draft.start}:00`, end_time: `${draft.end}:00`, color: draft.color, ...(isNew ? { sort_order: list.length } : {}) };
    const [saved] = await store.save('shift_templates', [patch]);
    setEditing(null);
    const timesChanged = previous && (short(previous.start_time) !== draft.start || short(previous.end_time) !== draft.end || previous.name !== patch.name);
    if (timesChanged) {
      Alert.alert('Mettre à jour le calendrier ?', `Appliquer les nouveaux horaires aux créneaux « ${patch.name} » à venir ?`, [
        { text: 'Non', style: 'cancel' },
        { text: 'Oui', onPress: () => reflowTemplateEvents(store, saved as ShiftTemplate) },
      ]);
    }
  }

  function remove(t: ShiftTemplate) {
    Alert.alert(`Supprimer « ${t.name} » ?`, 'Les créneaux déjà posés dans le calendrier sont conservés.', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: async () => {
          await store.remove('shift_templates', [t.id]);
          setEditing(null);
        },
      },
    ]);
  }

  const editor = (onDelete?: () => void) => (
    <Card style={{ gap: spacing.md }}>
      <TextField label="Nom" value={draft.name} onChangeText={(name) => setDraft({ ...draft, name })} maxLength={30} autoFocus placeholder="Ex. Week-end" />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text tone="muted">Début</Text>
        <DateTimeField mode="time" label="Heure de début" value={toDate(draft.start)} onChange={(d) => setDraft({ ...draft, start: formatTime(d) })} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text tone="muted">Fin</Text>
        <DateTimeField mode="time" label="Heure de fin" value={toDate(draft.end)} onChange={(d) => setDraft({ ...draft, end: formatTime(d) })} />
      </View>
      {draft.end <= draft.start ? (
        <Text variant="caption" tone="muted">
          Se termine le lendemain.
        </Text>
      ) : null}
      <ColorPicker value={draft.color} onChange={(color) => setDraft({ ...draft, color })} />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button title="Annuler" kind="secondary" onPress={() => setEditing(null)} style={{ flex: 1 }} />
        <Button title="Enregistrer" onPress={save} disabled={!draft.name.trim()} style={{ flex: 1 }} />
      </View>
      {onDelete ? <Button title="Supprimer ce créneau" kind="ghost" onPress={onDelete} /> : null}
    </Card>
  );

  return (
    <SubScreen title="Créneaux types" right={<Button title="Ajouter" small kind="secondary" onPress={() => startEdit(null)} />}>
      <Text tone="muted">Vos horaires de travail habituels. Ils servent à remplir le calendrier en quelques touches avec la saisie en masse.</Text>
      {editing === 'new' && <Animated.View entering={FadeIn}>{editor()}</Animated.View>}
      {list.map((t) => (
        <Animated.View key={t.id} layout={LinearTransition}>
          {editing === t.id ? (
            editor(() => remove(t))
          ) : (
            <Pressable
              onPress={() => startEdit(t)}
              accessibilityRole="button"
              accessibilityLabel={`Modifier ${t.name}, de ${formatHour(t.start_time)} à ${formatHour(t.end_time)}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
              <View style={{ width: 12, alignSelf: 'stretch', borderRadius: 6, backgroundColor: t.color }} />
              <View style={{ flex: 1 }}>
                <Text variant="label">{t.name}</Text>
                <Text variant="caption" tone="muted">
                  {formatHour(t.start_time)} – {formatHour(t.end_time)}
                  {t.end_time <= t.start_time ? ' (lendemain)' : ''}
                </Text>
              </View>
              <Icon name="edit" color={c.textMuted} size={18} />
            </Pressable>
          )}
        </Animated.View>
      ))}
    </SubScreen>
  );
}
