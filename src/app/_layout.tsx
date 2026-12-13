import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ConfettiHost } from '@/components/Confetti';
import { DataProvider } from '@/data/DataProvider';
import { AlertHost } from '@/lib/alert';
import { onReminderOpened } from '@/lib/notifications';
import { AuthProvider, useAuth } from '@/providers/AuthProvider';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootStack() {
  const { theme } = useTheme();
  const { session, loading, profile } = useAuth();
  const signedIn = !!session;
  const hasCouple = !!profile?.couple_id;

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync().catch(() => {});
  }, [loading]);

  // Toucher un rappel ouvre l'événement
  useEffect(() => {
    if (!signedIn || !hasCouple) return;
    return onReminderOpened((url) => router.push(url as never));
  }, [signedIn, hasCouple]);

  if (loading) return null;

  return (
    <>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.background } }}>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="connexion" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && !hasCouple}>
          <Stack.Screen name="couple" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && hasCouple}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="evenement" options={{ presentation: 'modal' }} />
          <Stack.Screen name="saisie-masse" />
          <Stack.Screen name="categories" />
          <Stack.Screen name="creneaux" />
          <Stack.Screen name="envie" options={{ presentation: 'modal' }} />
          <Stack.Screen name="envie-faite" options={{ presentation: 'modal' }} />
          <Stack.Screen name="souvenir" />
          <Stack.Screen name="medicament" />
        </Stack.Protected>
        <Stack.Screen name="auth/callback" />
      </Stack>
      <ConfettiHost />
      <AlertHost />
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <AuthProvider>
            <DataProvider>
              <RootStack />
            </DataProvider>
          </AuthProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
