import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { askForPhotos } from '@/components/photos/addPhotos';
import { PhotoGrid } from '@/components/photos/PhotoGrid';
import { PhotoViewer } from '@/components/photos/PhotoViewer';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DateTimeField } from '@/components/ui/DateTimeField';
import { SubScreen } from '@/components/ui/SubScreen';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { useData } from '@/data/DataProvider';
import { useLiveQuery } from '@/data/hooks';
import { memoryCard, type MemoryCard } from '@/data/memories';
import { deletePhoto, queuePhotos, type PhotoItem } from '@/data/photos';
import { fromKey, toKey } from '@/lib/dates';
import { deleteLocalPhoto } from '@/lib/photoFiles';
import { useColors } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/themes';
import { Alert } from '@/lib/alert';

/** Fiche d'un souvenir : date, notes et photos. */
export default function SouvenirScreen() {
  const c = useColors();
  const { store } = useData();
  const { id } = useLocalSearchParams<{ id: string }>();
  const card = useLiveQuery<MemoryCard | null | undefined>(['memories', 'memory_photos', 'wishes', 'wish_categories'], (s) => memoryCard(s, id), [id], undefined);
  const [notes, setNotes] = useState<string | null>(null);
  const [day, setDay] = useState<Date | null>(null);
  const [adding, setAdding] = useState(false);
  const [viewer, setViewer] = useState<number | null>(null);

  // Supprimé entre-temps (par exemple depuis l'autre téléphone) : on referme la fiche.
  useEffect(() => {
    if (card === null) router.back();
  }, [card]);

  if (!card) return <SubScreen title="Souvenir">{null}</SubScreen>;

  const memory = card.memory;
  const currentNotes = notes ?? memory.notes ?? '';
  const currentDay = day ?? fromKey(memory.happened_on);
  const dirty = (notes !== null && notes.trim() !== (memory.notes ?? '')) || (day !== null && toKey(day) !== memory.happened_on);

  async function save() {
    await store.save('memories', [{ id: memory.id, notes: currentNotes.trim() || null, happened_on: toKey(currentDay) }]);
    setNotes(null);
    setDay(null);
  }

  async function add() {
    setAdding(true);
    try {
      const picked = await askForPhotos();
      await queuePhotos(store, memory.id, picked);
    } finally {
      setAdding(false);
    }
  }

  function remove(p: PhotoItem) {
    Alert.alert('Supprimer cette photo ?', 'Elle disparaîtra pour vous deux.', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: async () => {
          setViewer(null);
          await deletePhoto(store, p);
          deleteLocalPhoto(p.id);
        },
      },
    ]);
  }

  return (
    <SubScreen
      title={card.wishTitle ?? 'Souvenir'}
      right={
        card.wishId ? (
          <Pressable
            onPress={() => router.push({ pathname: '/envie', params: { id: card.wishId! } })}
            accessibilityRole="button"
            accessibilityLabel="Voir l'envie"
            hitSlop={10}>
            <Icon name="link" color={c.primary} />
          </Pressable>
        ) : null
      }
      footer={dirty ? <Button title="Enregistrer" onPress={save} /> : null}>
      <Card style={{ gap: spacing.md }}>
        {card.categoryName ? (
          <Text variant="caption" tone="muted">
            {card.emoji} {card.categoryName}
          </Text>
        ) : null}
        <View style={{ alignItems: 'flex-start' }}>
          <DateTimeField mode="date" label="Date de l'aventure" value={currentDay} onChange={setDay} />
        </View>
      </Card>

      <TextField
        label="Notes"
        value={currentNotes}
        onChangeText={setNotes}
        multiline
        placeholder="Ce qui vous a marqués, une anecdote…"
        style={{ minHeight: 110, textAlignVertical: 'top' }}
      />

      <View style={{ gap: spacing.sm }}>
        <Text variant="label">
          Photos{card.photos.length ? ` (${card.photos.length})` : ''}
        </Text>
        <PhotoGrid photos={card.photos} onOpen={setViewer} onAdd={add} adding={adding} />
        {card.photos.some((p) => p.pending) ? (
          <Text variant="caption" tone="muted">
            Les photos marquées d'une horloge partiront dès que le téléphone sera en ligne.
          </Text>
        ) : null}
      </View>

      <PhotoViewer photos={card.photos} index={viewer} onClose={() => setViewer(null)} onDelete={remove} />
    </SubScreen>
  );
}
