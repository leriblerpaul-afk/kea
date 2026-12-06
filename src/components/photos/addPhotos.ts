import { Alert } from 'react-native';

import { pickAndCompress, type PhotoSource } from '@/lib/photoFiles';
import type { LocalPhoto } from '@/data/photos';

function chooseSource(): Promise<PhotoSource | null> {
  return new Promise((resolve) => {
    Alert.alert('Ajouter des photos', undefined, [
      { text: 'Galerie', onPress: () => resolve('library') },
      { text: 'Appareil photo', onPress: () => resolve('camera') },
      { text: 'Annuler', style: 'cancel', onPress: () => resolve(null) },
    ], { cancelable: true, onDismiss: () => resolve(null) });
  });
}

/** Demande la source, ouvre le sélecteur et compresse. Affiche l'erreur éventuelle en français. */
export async function askForPhotos(): Promise<LocalPhoto[]> {
  const source = await chooseSource();
  if (!source) return [];
  try {
    return await pickAndCompress(source);
  } catch (e) {
    Alert.alert('Photos', e instanceof Error ? e.message : "Impossible d'ajouter ces photos.");
    return [];
  }
}
