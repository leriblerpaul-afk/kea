import { useState } from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Mascot } from '@/components/Mascot';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { signOut } from '@/lib/auth';
import { frenchError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { spacing } from '@/theme/themes';

/** Après la première connexion : créer l'espace du couple ou le rejoindre avec le code reçu. */
export default function CoupleScreen() {
  const { profile, refresh } = useAuth();
  const [name, setName] = useState('Nous deux');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(kind: 'create' | 'join') {
    setError(null);
    setBusy(kind);
    try {
      const { error: rpcError } =
        kind === 'create'
          ? await supabase.rpc('create_couple', { couple_name: name })
          : await supabase.rpc('join_couple', { code: code.trim().toUpperCase() });
      if (rpcError) throw rpcError;
      await refresh();
    } catch (e) {
      setError(frenchError(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen tabs={false}>
        <Animated.View entering={FadeInDown.duration(400)} style={{ alignItems: 'center', gap: spacing.sm }}>
          <Mascot size={120} mood="curious" />
          <Text variant="heading" center accessibilityRole="header">
            Bienvenue{profile?.display_name ? `, ${profile.display_name}` : ''} !
          </Text>
          <Text tone="muted" center>
            Kea se partage à deux. Créez votre espace, ou rejoignez celui de votre moitié avec son code.
          </Text>
        </Animated.View>

        {error ? (
          <Text tone="danger" center accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}

        <Card style={{ gap: spacing.md }}>
          <Text variant="subheading">Créer notre espace</Text>
          <TextField label="Nom de l'espace" value={name} onChangeText={setName} maxLength={40} />
          <Button title="Créer" onPress={() => run('create')} loading={busy === 'create'} disabled={busy !== null} />
        </Card>

        <Card style={{ gap: spacing.md }}>
          <Text variant="subheading">Rejoindre avec un code</Text>
          <TextField
            label="Code à 6 caractères"
            hint="Il s'affiche dans les Réglages de l'autre téléphone."
            value={code}
            onChangeText={(t) => setCode(t.replace(/[^a-zA-Z0-9]/g, '').toUpperCase())}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={6}
            style={{ fontSize: 24, letterSpacing: 8, textAlign: 'center', fontWeight: '700' }}
          />
          <Button
            title="Rejoindre"
            kind="accent"
            onPress={() => run('join')}
            loading={busy === 'join'}
            disabled={busy !== null || code.length !== 6}
          />
        </Card>

        <Button title="Se déconnecter" kind="ghost" onPress={() => signOut()} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
