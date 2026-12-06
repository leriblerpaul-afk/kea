import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Mascot } from '@/components/Mascot';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DateTimeField } from '@/components/ui/DateTimeField';
import { Segmented } from '@/components/ui/Segmented';
import { SubScreen } from '@/components/ui/SubScreen';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { useData } from '@/data/DataProvider';
import type { Wish } from '@/data/tables';
import { markWishDone } from '@/data/wishes';
import { addDays, startOfDay, toKey } from '@/lib/dates';
import { celebrate } from '@/lib/celebrate';
import { spacing } from '@/theme/themes';

type When = 'today' | 'yesterday' | 'other';

/**
 * « On l'a fait ! » : choix de la date (aujourd'hui par défaut), notes, puis
 * création automatique de l'événement du calendrier et du souvenir.
 */
export default function EnvieFaiteScreen() {
  const { store } = useData();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [wish, setWish] = useState<Wish | null>(null);
  const [when, setWhen] = useState<When>('today');
  const [other, setOther] = useState(() => startOfDay(new Date()));
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    store.get('wishes', id).then((w) => (w ? setWish(w as Wish) : router.back()));
  }, [id, store]);

  const day = when === 'today' ? startOfDay(new Date()) : when === 'yesterday' ? addDays(startOfDay(new Date()), -1) : other;

  async function confirm() {
    if (!wish) return;
    setSaving(true);
    try {
      const { memoryId } = await markWishDone(store, { wish, day: toKey(day) });
      if (notes.trim()) await store.save('memories', [{ id: memoryId, notes: notes.trim() }]);
      celebrate();
      router.back();
    } finally {
      setSaving(false);
    }
  }

  return (
    <SubScreen title="On l'a fait !" footer={<Button title="Valider l'aventure" kind="accent" onPress={confirm} loading={saving} disabled={!wish} />}>
      <Animated.View entering={FadeInDown} style={{ alignItems: 'center', gap: spacing.sm }}>
        <Mascot size={110} mood="happy" />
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
            <DateTimeField mode="date" label="Date de l'aventure" value={other} onChange={(d) => setOther(startOfDay(d))} />
          </View>
        ) : null}
      </Card>

      <TextField label="Notes du souvenir (optionnel)" value={notes} onChangeText={setNotes} multiline placeholder="Ce qui vous a marqués, une anecdote…" style={{ minHeight: 110, textAlignVertical: 'top' }} />
    </SubScreen>
  );
}
