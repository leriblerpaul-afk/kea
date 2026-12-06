import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { useLiveQuery } from '@/data/hooks';
import { pendingPhotoCount } from '@/data/photos';
import { formatBytes, STORAGE_QUOTA_BYTES } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useColors } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';

import { Card } from './ui/Card';
import { Text } from './ui/Text';

interface Usage {
  couple_bytes: number;
  bucket_bytes: number;
  photo_count: number;
}

/** Espace photo utilisé sur le 1 Go gratuit de Supabase. */
export function StorageCard() {
  const c = useColors();
  const [usage, setUsage] = useState<Usage | null>(null);
  const [offline, setOffline] = useState(false);
  const pending = useLiveQuery(['memory_photos'], pendingPhotoCount, [], 0);

  useFocusEffect(
    useCallback(() => {
      supabase
        .rpc('storage_usage')
        .single<Usage>()
        .then(({ data, error }) => {
          if (error || !data) setOffline(true);
          else {
            setOffline(false);
            setUsage({
              couple_bytes: Number(data.couple_bytes),
              bucket_bytes: Number(data.bucket_bytes),
              photo_count: Number(data.photo_count),
            });
          }
        });
    }, []),
  );

  const used = usage?.bucket_bytes ?? 0;
  const ratio = Math.min(1, used / STORAGE_QUOTA_BYTES);

  return (
    <Card style={{ gap: spacing.sm }}>
      <Text variant="subheading" accessibilityRole="header">
        Espace photos
      </Text>
      {usage ? (
        <>
          <Text>
            {formatBytes(used)} utilisés sur 1 Go
            <Text tone="muted"> · {usage.photo_count} photo{usage.photo_count > 1 ? 's' : ''}</Text>
          </Text>
          <View
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: 100, now: Math.round(ratio * 100) }}
            style={{ height: 10, borderRadius: radius.pill, backgroundColor: c.surfaceAlt, overflow: 'hidden' }}>
            <View
              style={{
                width: `${Math.max(ratio * 100, 1)}%`,
                height: '100%',
                borderRadius: radius.pill,
                backgroundColor: ratio > 0.85 ? c.danger : c.primary,
              }}
            />
          </View>
          <Text variant="caption" tone="muted">
            Les photos sont compressées (environ 300 Ko chacune) : de quoi en garder plus de 3 000.
          </Text>
        </>
      ) : (
        <Text tone="muted">{offline ? 'Disponible avec une connexion internet.' : 'Calcul en cours…'}</Text>
      )}
      {pending > 0 ? (
        <Text variant="caption" tone="muted">
          {pending} photo{pending > 1 ? 's' : ''} en attente d'envoi depuis ce téléphone.
        </Text>
      ) : null}
    </Card>
  );
}
