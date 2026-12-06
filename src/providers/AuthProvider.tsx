import type { Session } from '@supabase/supabase-js';
import { Storage } from 'expo-sqlite/kv-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { supabase } from '@/lib/supabase';
import type { Couple, Profile } from '@/lib/types';

const CACHE_KEY = 'kea.account';

interface AccountCache {
  profile: Profile | null;
  couple: Couple | null;
  partner: Profile | null;
}

interface AuthContextValue extends AccountCache {
  session: Session | null;
  /** Vrai tant que la session locale n'a pas été lue. */
  loading: boolean;
  /** Recharge profil, espace et partenaire depuis Supabase. */
  refresh: () => Promise<void>;
  updateProfile: (patch: Partial<Pick<Profile, 'display_name' | 'theme'>>) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readCache(): AccountCache {
  try {
    const raw = Storage.getItemSync(CACHE_KEY);
    if (raw) return JSON.parse(raw) as AccountCache;
  } catch {
    // cache illisible : on repart de zéro
  }
  return { profile: null, couple: null, partner: null };
}

function writeCache(value: AccountCache | null) {
  try {
    if (value) Storage.setItemSync(CACHE_KEY, JSON.stringify(value));
    else Storage.removeItemSync(CACHE_KEY);
  } catch {
    // stockage indisponible : sans conséquence
  }
}

/**
 * Session Supabase + profil, espace couple et partenaire.
 * Les infos du compte sont mises en cache pour démarrer sans réseau.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [account, setAccount] = useState<AccountCache>(readCache);
  const [refreshedFor, setRefreshedFor] = useState<string | null>(null);

  const userId = session?.user.id ?? null;

  const refresh = useCallback(async () => {
    if (!userId) return;
    const { data: profile, error } = await supabase
      .from('profiles')
      .select('id, display_name, avatar_url, theme, couple_id')
      .eq('id', userId)
      .maybeSingle<Profile>();
    if (error) {
      setRefreshedFor(userId); // hors ligne : on garde le cache
      return;
    }
    let couple: Couple | null = null;
    let partner: Profile | null = null;
    if (profile?.couple_id) {
      const [c, p] = await Promise.all([
        supabase.from('couples').select('id, name, invite_code, created_by').eq('id', profile.couple_id).maybeSingle<Couple>(),
        supabase
          .from('profiles')
          .select('id, display_name, avatar_url, theme, couple_id')
          .eq('couple_id', profile.couple_id)
          .neq('id', userId)
          .maybeSingle<Profile>(),
      ]);
      couple = c.data ?? null;
      partner = p.data ?? null;
    }
    const next = { profile: profile ?? null, couple, partner };
    setAccount(next);
    writeCache(next);
    setRefreshedFor(userId);
  }, [userId]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (!next) {
        setAccount({ profile: null, couple: null, partner: null });
        writeCache(null);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    // refresh() ne met l'état à jour qu'après les requêtes réseau, pas de rendu en cascade.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
  }, [refresh]);

  const updateProfile = useCallback(
    async (patch: Partial<Pick<Profile, 'display_name' | 'theme'>>) => {
      if (!userId) return;
      setAccount((prev) => {
        const next = { ...prev, profile: prev.profile ? { ...prev.profile, ...patch } : prev.profile };
        writeCache(next);
        return next;
      });
      await supabase.from('profiles').update(patch).eq('id', userId);
    },
    [userId],
  );

  // Première connexion sans cache : on attend le profil avant d'afficher un écran.
  const waitingProfile = !!userId && !account.profile && refreshedFor !== userId;
  const value = useMemo(
    () => ({ session, loading: loading || waitingProfile, ...account, refresh, updateProfile }),
    [session, loading, waitingProfile, account, refresh, updateProfile],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans AuthProvider');
  return ctx;
}
