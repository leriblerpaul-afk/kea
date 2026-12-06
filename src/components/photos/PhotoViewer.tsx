import { useState } from 'react';
import { FlatList, Modal, Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { Text } from '@/components/ui/Text';
import type { PhotoItem } from '@/data/photos';
import { spacing } from '@/theme/themes';

import { PhotoImage } from './PhotoImage';

interface PhotoViewerProps {
  photos: PhotoItem[];
  /** Index ouvert, ou null pour fermer. */
  index: number | null;
  onClose: () => void;
  onDelete?: (p: PhotoItem) => void;
  caption?: (p: PhotoItem) => string | null;
}

// Le visualiseur est toujours sombre, quel que soit le thème (photos en plein écran).
const WHITE = '#FFFFFF';

/** Plein écran, balayage horizontal entre les photos. */
export function PhotoViewer({ photos, index, onClose, onDelete, caption }: PhotoViewerProps) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [current, setCurrent] = useState(index ?? 0);
  const [opened, setOpened] = useState(index);
  if (index !== opened) {
    setOpened(index);
    if (index !== null) setCurrent(index);
  }
  const photo = photos[current];

  return (
    <Modal visible={index !== null} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#000000' }}>
        {index !== null ? (
          <FlatList
            data={photos}
            horizontal
            pagingEnabled
            initialScrollIndex={index}
            getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
            keyExtractor={(p) => p.id}
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => setCurrent(Math.round(e.nativeEvent.contentOffset.x / width))}
            renderItem={({ item }) => <PhotoImage photo={item} contentFit="contain" style={{ width, height }} />}
          />
        ) : null}
        <View style={{ position: 'absolute', top: insets.top + spacing.sm, left: spacing.md, right: spacing.md, flexDirection: 'row', alignItems: 'center' }}>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Fermer" hitSlop={12} style={{ padding: spacing.sm }}>
            <Icon name="close" color={WHITE} size={26} />
          </Pressable>
          <Text style={{ flex: 1, color: WHITE, textAlign: 'center' }}>
            {photos.length > 1 ? `${current + 1} / ${photos.length}` : ''}
          </Text>
          {onDelete && photo ? (
            <Pressable onPress={() => onDelete(photo)} accessibilityRole="button" accessibilityLabel="Supprimer la photo" hitSlop={12} style={{ padding: spacing.sm }}>
              <Icon name="trash" color={WHITE} size={24} />
            </Pressable>
          ) : (
            <View style={{ width: 42 }} />
          )}
        </View>
        {photo && caption?.(photo) ? (
          <View style={{ position: 'absolute', bottom: insets.bottom + spacing.lg, left: spacing.lg, right: spacing.lg }}>
            <Text style={{ color: WHITE, textAlign: 'center' }}>{caption(photo)}</Text>
          </View>
        ) : null}
        {photo?.pending ? (
          <Text variant="caption" style={{ position: 'absolute', bottom: insets.bottom + 4, alignSelf: 'center', color: WHITE }}>
            {photo.failed ? "L'envoi de cette photo a échoué" : "En attente d'envoi"}
          </Text>
        ) : null}
      </View>
    </Modal>
  );
}
