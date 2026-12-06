import { createClient } from '@supabase/supabase-js';
import { Storage } from 'expo-sqlite/kv-store';
import { AppState } from 'react-native';

import { SUPABASE_KEY, SUPABASE_URL, isSupabaseConfigured } from './env';

export const supabase = createClient(
  isSupabaseConfigured ? SUPABASE_URL : 'https://placeholder.supabase.co',
  isSupabaseConfigured ? SUPABASE_KEY : 'placeholder-anon-key-not-configured',
  {
    auth: {
      storage: Storage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      flowType: 'pkce',
    },
  },
);

// Rafraîchit le jeton seulement quand l'app est au premier plan (recommandation Supabase pour React Native).
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
