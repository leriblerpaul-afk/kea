import { ActivityIndicator, Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Text } from '@/components/ui/Text';
import type { PhotoItem } from '@/data/photos';
import { useColors } from '@/theme/ThemeProvider';
import { radius } from '@/theme/themes';

import { PhotoImage } from './PhotoImage';

interface PhotoGridProps {
  photos: PhotoItem[];
  onOpen: (index: number) => void;
  onAdd?: () => void;
  adding?: boolean;
  columns?: number;
}

/** Grille de vignettes carrées, avec une case « Ajouter » en premier. */
export function PhotoGrid({ photos, onOpen, onAdd, adding, columns = 3 }: PhotoGridProps) {
  const c = useColors();
  const basis = `${100 / columns}%` as const;
  const cell = { flexBasis: basis, aspectRatio: 1, padding: 3 } as const;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -3 }}>
      {onAdd ? (
        <View style={cell}>
          <Pressable
            onPress={onAdd}
            disabled={adding}
            accessibilityRole="button"
            accessibilityLabel="Ajouter des photos"
            style={{ flex: 1, borderRadius: radius.md, borderWidth: 2, borderStyle: 'dashed', borderColor: c.border, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
            {adding ? <ActivityIndicator color={c.primary} /> : <Icon name="plus" color={c.primary} />}
            <Text variant="caption" tone="muted">
              {adding ? 'Compression…' : 'Ajouter'}
            </Text>
          </Pressable>
        </View>
      ) : null}
      {photos.map((p, i) => (
        <View key={p.id} style={cell}>
          <Pressable onPress={() => onOpen(i)} accessibilityRole="imagebutton" accessibilityLabel={`Photo ${i + 1} sur ${photos.length}`} style={{ flex: 1 }}>
            <PhotoImage photo={p} showStatus style={{ flex: 1, borderRadius: radius.md }} />
          </Pressable>
        </View>
      ))}
    </View>
  );
}
