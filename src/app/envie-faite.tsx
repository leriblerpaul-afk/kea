import { router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Icon } from '@/components/Icon';
import { Logo } from '@/components/Logo';
import { askForPhotos } from '@/components/photos/addPhotos';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DateTimeField } from '@/components/ui/DateTimeField';
import { Segmented } from '@/components/ui/Segmented';
import { SubScreen } from '@/components/ui/SubScreen';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { useData } from '@/data/DataProvider';
import { queuePhotos, type LocalPhoto } from '@/data/photos';
import type { Wish } from '@/data/tables';
import { markWishDone } from '@/data/wishes';
import { addDays, startOfDay, toKey } from '@/lib/dates';
import { celebrate } from '@/lib/celebrate';
import { deleteLocalPhoto } from '@/lib/photoFiles';
import { useColors } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';

type When = 'today' | 'yesterday' | 'other';

/**
 * « On l'a fait ! » : choix de la date (aujourd'hui par défaut), notes, puis
 * création automatique de l'événement du calendrier et du souvenir.
 */
export default function EnvieFaiteScreen() {
  const c = useColors();
  const { store } = useData();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [wish, setWish] = useState<Wish | null>(null);
  const [when, setWhen] = useState<When>('today');
  const [other, setOther] = useState(() => startOfDay(new Date()));
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [photos, setPhotos] = useState<LocalPhoto[]>([]);
  const [adding, setAdding] = useState(false);
  // Photos choisies puis abandonnées (écran fermé sans valider) : on efface leurs fichiers.
  const kept = useRef(false);
  const picked = useRef<LocalPhoto[]>([]);
  useEffect(() => {
    picked.current = photos;
  }, [photos]);
  useEffect(
    () => () => {
      if (!kept.current) picked.current.forEach((p) => deleteLocalPhoto(p.id));
    },
    [],
  );

  useEffect(() => {
    store.get('wishes', id).then((w) => (w ? setWish(w as Wish) : router.back()));
  }, [id, store]);

  const today = startOfDay(new Date());
  // « On l'a fait » : jamais dans le futur (pour prévoir, on ajoute l'envie au calendrier).
  const day = when === 'today' ? today : when === 'yesterday' ? addDays(today, -1) : other > today ? today : other;

  async function confirm() {
    if (!wish) return;
    setSaving(true);
    try {
      const done = await markWishDone(store, { wish, day: toKey(day) });
      const memoryId = done.memoryId ?? wish.id;
      if (notes.trim()) await store.save('memories', [{ id: memoryId, notes: notes.trim() }]);
      await queuePhotos(store, memoryId, photos);
      kept.current = true;
      celebrate();
      router.back();
    } finally {
      setSaving(false);
    }
  }

  async function addPhotos() {
    setAdding(true);
    try {
      const more = await askForPhotos();
      setPhotos((p) => [...p, ...more]);
    } finally {
      setAdding(false);
    }
  }

  function dropPhoto(id: string) {
    deleteLocalPhoto(id);
    setPhotos((p) => p.filter((x) => x.id !== id));
  }

  return (
    <SubScreen title="On l'a fait !" footer={<Button title="Valider l'aventure" kind="accent" onPress={confirm} loading={saving} disabled={!wish} />}>
      <Animated.View entering={FadeInDown} style={{ alignItems: 'center', gap: spacing.sm }}>
        <Logo size={110} />
        <Text variant="heading" center>
          {wish?.title ?? ''}
        </Text>
        <Text tone="muted" center>
          Un événement sera ajouté au calendrier et un souvenir créé pour vous deux.
        </Text>
      </Animated.View>

      <Card style={{ gap: spacing.md }}>
        <Text variant="label">Quand ?</Text>
        <Segmented
          options={[
            { value: 'today', label: "Aujourd'hui" },
            { value: 'yesterday', label: 'Hier' },
            { value: 'other', label: 'Autre date' },
          ]}
          value={when}
          onChange={setWhen}
        />
        {when === 'other' ? (
          <View style={{ alignItems: 'flex-start' }}>
            <DateTimeField mode="date" label="Date de l'aventure" value={other} maximumDate={today} onChange={(d) => setOther(startOfDay(d))} />
          </View>
        ) : null}
      </Card>

      <TextField label="Notes du souvenir (optionnel)" value={notes} onChangeText={setNotes} multiline placeholder="Ce qui vous a marqués, une anecdote…" style={{ minHeight: 110, textAlignVertical: 'top' }} />

      <View style={{ gap: spacing.sm }}>
        <Text variant="label">Photos (optionnel)</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          <Pressable
            onPress={addPhotos}
            disabled={adding}
            accessibilityRole="button"
            accessibilityLabel="Ajouter des photos"
            style={{ width: 88, height: 88, borderRadius: radius.md, borderWidth: 2, borderStyle: 'dashed', borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}>
            {adding ? <ActivityIndicator color={c.primary} /> : <Icon name="plus" color={c.primary} />}
          </Pressable>
          {photos.map((p, i) => (
            <View key={p.id}>
              <Image source={{ uri: p.uri }} style={{ width: 88, height: 88, borderRadius: radius.md }} contentFit="cover" accessibilityLabel={`Photo ${i + 1}`} />
              <Pressable
                onPress={() => dropPhoto(p.id)}
                accessibilityRole="button"
                accessibilityLabel={`Retirer la photo ${i + 1}`}
                hitSlop={8}
                style={{ position: 'absolute', top: 4, right: 4, backgroundColor: c.surface, borderRadius: 12, padding: 3 }}>
                <Icon name="close" size={14} color={c.text} />
              </Pressable>
            </View>
          ))}
        </ScrollView>
        <Text variant="caption" tone="muted">
          Compressées automatiquement (environ 300 Ko chacune). Hors ligne, elles partiront plus tard.
        </Text>
      </View>
    </SubScreen>
  );
}
