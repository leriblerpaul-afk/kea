import { Image } from 'expo-image';
import { View } from 'react-native';

import { readableTextOn } from '@/theme/contrast';
import { useColors } from '@/theme/ThemeProvider';

import { Text } from './ui/Text';

interface AvatarProps {
  name?: string | null;
  url?: string | null;
  size?: number;
  /** Couleur de repli quand il n'y a pas de photo */
  color?: string;
}

/** Petite photo de profil Google, ou initiale sur une pastille colorée. */
export function Avatar({ name, url, size = 32, color }: AvatarProps) {
  const c = useColors();
  const bg = color ?? c.accent;
  const initial = (name ?? '?').trim().charAt(0).toUpperCase() || '?';
  return (
    <View
      accessibilityLabel={name ? `Avatar de ${name}` : 'Avatar'}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        borderWidth: 2,
        borderColor: c.surface,
      }}>
      {url ? (
        <Image source={{ uri: url }} style={{ width: size, height: size }} cachePolicy="disk" />
      ) : (
        <Text maxFontSizeMultiplier={1} style={{ color: readableTextOn(bg), fontWeight: '700', fontSize: size * 0.45 }}>
          {initial}
        </Text>
      )}
    </View>
  );
}
