import { Redirect, useGlobalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { completeSignInFromUrl } from '@/lib/auth';
import { useColors } from '@/theme/ThemeProvider';

/**
 * Point d'arrivée du lien kea://auth/callback quand le système rouvre l'app
 * (au lieu de rendre la main au navigateur intégré).
 */
export default function AuthCallback() {
  const c = useColors();
  const params = useGlobalSearchParams<{ code?: string; error?: string; error_description?: string }>();
  const [done, setDone] = useState(false);

  useEffect(() => {
    const query = Object.entries(params)
      .filter(([, v]) => typeof v === 'string')
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v as string)}`)
      .join('&');
    completeSignInFromUrl(`kea://auth/callback?${query}`)
      .catch(() => {})
      .finally(() => setDone(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (done) return <Redirect href="/" />;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.background }}>
      <ActivityIndicator color={c.primary} />
    </View>
  );
}
