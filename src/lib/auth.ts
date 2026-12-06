import * as WebBrowser from 'expo-web-browser';

import { AUTH_REDIRECT_URL, isSupabaseConfigured } from './env';
import { supabase } from './supabase';

WebBrowser.maybeCompleteAuthSession();

export type CallbackResult = { code: string } | { error: string } | null;

/** Lit le code (ou l'erreur) renvoyé par Supabase dans l'URL de retour kea://auth/callback?code=… */
export function parseAuthCallback(url: string): CallbackResult {
  const [beforeHash, hash = ''] = url.split('#');
  const [, search = ''] = beforeHash.split('?');
  const params = new Map<string, string>();
  for (const part of [...search.split('&'), ...hash.split('&')]) {
    if (!part) continue;
    const [k, v = ''] = part.split('=');
    params.set(decodeURIComponent(k), decodeURIComponent(v.replace(/\+/g, ' ')));
  }
  const error = params.get('error_description') ?? params.get('error');
  if (error) return { error };
  const code = params.get('code');
  return code ? { code } : null;
}

/** Termine la connexion à partir de l'URL de retour. Ne fait rien si la session existe déjà. */
export async function completeSignInFromUrl(url: string): Promise<void> {
  const parsed = parseAuthCallback(url);
  if (!parsed) return;
  if ('error' in parsed) throw new Error(parsed.error);
  const { data } = await supabase.auth.getSession();
  if (data.session) return;
  const { error } = await supabase.auth.exchangeCodeForSession(parsed.code);
  if (error) throw error;
}

/**
 * Connexion Google dans un navigateur intégré (OAuth Supabase, flux PKCE).
 * Fonctionne à l'identique sur Android et iPhone, sans SDK Google natif.
 * Renvoie false si l'utilisateur a fermé la fenêtre.
 */
export async function signInWithGoogle(): Promise<boolean> {
  if (!isSupabaseConfigured) {
    throw new Error("Supabase n'est pas configuré dans cette version de l'app (voir docs/SUPABASE.md).");
  }
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: AUTH_REDIRECT_URL, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
  });
  if (error) throw error;
  const result = await WebBrowser.openAuthSessionAsync(data.url, AUTH_REDIRECT_URL);
  if (result.type !== 'success') return false;
  await completeSignInFromUrl(result.url);
  return true;
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut({ scope: 'local' });
}
