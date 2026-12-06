import { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Mascot } from '@/components/Mascot';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { signInWithGoogle } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/env';
import { frenchError } from '@/lib/errors';
import { useColors } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/themes';

export default function ConnexionScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onGoogle() {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (e) {
      setError(frenchError(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: c.background,
        paddingTop: insets.top + spacing.xxl,
        paddingBottom: insets.bottom + spacing.xl,
        paddingHorizontal: spacing.xl,
        justifyContent: 'space-between',
      }}>
      <Animated.View entering={FadeInDown.duration(500)} style={{ alignItems: 'center', gap: spacing.md, marginTop: spacing.xxl }}>
        <Mascot size={180} />
        <Text variant="title" center accessibilityRole="header">
          Kea
        </Text>
        <Text tone="muted" center style={{ maxWidth: 300 }}>
          Votre calendrier à deux et vos 10 000 choses à faire, toujours synchronisés.
        </Text>
      </Animated.View>

      <Animated.View entering={FadeInUp.delay(200).duration(500)} style={{ gap: spacing.md }}>
        {error ? (
          <Text tone="danger" center accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        {!isSupabaseConfigured ? (
          <Text tone="muted" center variant="caption">
            Cette version n'a pas encore les clés Supabase : ajoutez les secrets SUPABASE_URL et SUPABASE_PUBLISHABLE_KEY puis
            reconstruisez l'app.
          </Text>
        ) : null}
        <Button title="Continuer avec Google" onPress={onGoogle} loading={loading} />
      </Animated.View>
    </View>
  );
}
