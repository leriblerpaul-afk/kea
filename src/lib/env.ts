/** Clés Supabase injectées au build (secrets GitHub ou fichier .env local). */
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '';

export const isSupabaseConfigured = SUPABASE_URL.startsWith('https://') && SUPABASE_KEY.length > 20;

/** Adresse de retour après la connexion Google (à déclarer dans Supabase > Auth > URL Configuration). */
export const AUTH_REDIRECT_URL = 'kea://auth/callback';
