import { Image, type ImageStyle } from 'expo-image';
import { useEffect, useState } from 'react';
import { View, type StyleProp } from 'react-native';

import { Icon } from '@/components/Icon';
import { signedPhotoUrl } from '@/data/photoUrls';
import type { PhotoItem } from '@/data/photos';
import { localPhotoUri } from '@/lib/photoFiles';
import { useColors } from '@/theme/ThemeProvider';

interface PhotoImageProps {
  photo: Pick<PhotoItem, 'id' | 'storage_path' | 'pending' | 'failed'>;
  style?: StyleProp<ImageStyle>;
  contentFit?: 'cover' | 'contain';
  /** Pastille « en attente d'envoi » sur les vignettes. */
  showStatus?: boolean;
}

/** Photo d'un souvenir : fichier local si présent sur ce téléphone, sinon lien signé (mis en cache disque). */
export function PhotoImage({ photo, style, contentFit = 'cover', showStatus }: PhotoImageProps) {
  const c = useColors();
  const [local] = useState(() => localPhotoUri(photo.id));
  const [remote, setRemote] = useState<string | null>(null);

  useEffect(() => {
    if (local) return;
    let alive = true;
    signedPhotoUrl(photo.storage_path).then((u) => {
      if (alive) setRemote(u);
    });
    return () => {
      alive = false;
    };
  }, [local, photo.storage_path]);

  const uri = local ?? remote;
  return (
    <View style={[{ backgroundColor: c.surfaceAlt, overflow: 'hidden' }, style as object]}>
      {uri ? (
        <Image
          source={local ? { uri } : { uri, cacheKey: photo.storage_path }}
          cachePolicy="disk"
          contentFit={contentFit}
          transition={150}
          style={{ width: '100%', height: '100%' }}
          accessibilityIgnoresInvertColors
        />
      ) : null}
      {showStatus && (photo.pending || photo.failed) ? (
        <View
          accessibilityLabel={photo.failed ? "Échec de l'envoi" : "En attente d'envoi"}
          style={{ position: 'absolute', right: 4, bottom: 4, borderRadius: 10, padding: 3, backgroundColor: photo.failed ? c.danger : c.surface }}>
          <Icon name={photo.failed ? 'close' : 'clock'} size={12} color={photo.failed ? c.onDanger : c.textMuted} />
        </View>
      ) : null}
    </View>
  );
}
