import NetInfo from '@react-native-community/netinfo';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/providers/AuthProvider';

import { startBackgroundSync } from '@/lib/backgroundSync';
import { registerServerPush, syncReminders } from '@/lib/notifications';
import { notificationsEnabled } from '@/lib/reminderPrefs';
import { clearLocalPhotos } from '@/lib/photoFiles';

import { alignCategories } from './categories';
import type { LocalStore } from './local';
import { supabasePhotoRemote } from './photoRemote';
import { processPhotoQueue } from './photos';
import { clearPhotoUrls } from './photoUrls';
import { subscribeRealtime } from './supabaseRemote';
import { openLocalData } from './shared';
import { type SyncEngine, type SyncState } from './sync';
import { settleWishes } from './wishes';

interface DataContextValue {
  store: LocalStore;
  engine: SyncEngine;
}

const DataContext = createContext<DataContextValue | null>(null);

/** Intervalle de synchro de secours quand l'app est ouverte (le temps réel fait l'essentiel). */
const PERIODIC_MS = 2 * 60 * 1000;

/**
 * Ouvre la base locale, lance la synchro et le temps réel pour l'espace du couple.
 * Les écrans lisent la base locale : tout marche hors ligne.
 */
export function DataProvider({ children }: { children: ReactNode }) {
  const { session, profile } = useAuth();
  const coupleId = profile?.couple_id ?? null;
  const userId = session?.user.id ?? null;
  const [ctx, setCtx] = useState<DataContextValue | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 1. Ouverture de la base (une fois, partagée avec la synchro en arrière-plan)
  useEffect(() => {
    let cancelled = false;
    openLocalData().then((data) => {
      if (!cancelled) setCtx(data);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // 2. Changement de compte / d'espace : on vide la base si l'espace n'est plus le même
  useEffect(() => {
    if (!ctx || !coupleId || !userId) return;
    const { store, engine } = ctx;
    let stopRealtime: (() => void) | null = null;
    let interval: ReturnType<typeof setInterval> | null = null;
    let disposed = false;
    // Les fichiers photo partent d'abord, puis les données (dont les lignes des photos envoyées).
    let maintaining = false;
    const syncAll = async () => {
      await processPhotoQueue(store, supabasePhotoRemote).catch(() => {});
      await engine.sync();
      // Remises en ordre idempotentes : envies passées « faites », catégories communes.
      if (maintaining || disposed) return;
      maintaining = true;
      try {
        await settleWishes(store).catch(() => {});
        if (engine.state.status === 'idle') await alignCategories(store).catch(() => {});
      } finally {
        maintaining = false;
      }
    };

    (async () => {
      const previous = await store.getMeta('couple_id');
      if (previous && previous !== coupleId) {
        await store.reset();
        clearLocalPhotos();
        clearPhotoUrls();
      }
      await store.setMeta('couple_id', coupleId);
      store.setAccount(coupleId, userId);
      if (disposed) return;

      await engine.refreshPending();
      syncAll();

      stopRealtime = subscribeRealtime(
        coupleId,
        (table, row) => {
          engine.applyRealtime(table, row).catch(() => {});
        },
        (connected) => {
          // À la (re)connexion du temps réel, on rattrape ce qui a pu être manqué.
          if (connected) syncAll();
        },
      );
      interval = setInterval(() => syncAll(), PERIODIC_MS);
    })();

    // Rappels programmés sur le téléphone (Android) : suivis à chaque changement d'événements
    let reminderTimer: ReturnType<typeof setTimeout> | null = null;
    const planReminders = () => {
      if (reminderTimer) clearTimeout(reminderTimer);
      reminderTimer = setTimeout(() => syncReminders(store, userId).catch(() => {}), 1500);
    };
    planReminders();
    // Android : rappels envoyés par le serveur si Firebase est prêt (sinon rappels locaux)
    if (notificationsEnabled()) registerServerPush({ coupleId, userId }).then(planReminders, () => {});
    // Android : synchro périodique même app fermée, pour les rappels des événements créés par l'autre
    startBackgroundSync().catch(() => {});
    const unsubReminders = store.subscribe((tables) => {
      if (tables.has('events')) planReminders();
    });

    // Envoi rapide après chaque modification locale
    const unsubStore = store.subscribe(() => {
      engine.refreshPending().catch(() => {});
      if (debounce.current) clearTimeout(debounce.current);
      debounce.current = setTimeout(() => syncAll(), 600);
    });
    // Retour du réseau
    const unsubNet = NetInfo.addEventListener((s) => {
      if (s.isConnected && s.isInternetReachable !== false) syncAll();
    });
    // Retour au premier plan
    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') syncAll();
    });

    return () => {
      disposed = true;
      stopRealtime?.();
      if (interval) clearInterval(interval);
      unsubStore();
      unsubReminders();
      if (reminderTimer) clearTimeout(reminderTimer);
      unsubNet();
      appSub.remove();
    };
  }, [ctx, coupleId, userId]);

  // 3. Déconnexion : on efface les données locales
  useEffect(() => {
    if (ctx && !session) {
      ctx.store.setAccount(null, null);
      ctx.store.reset().catch(() => {});
      clearLocalPhotos();
      clearPhotoUrls();
    }
  }, [ctx, session]);

  if (!ctx) return null;
  return <DataContext.Provider value={ctx}>{children}</DataContext.Provider>;
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData doit être utilisé dans DataProvider');
  return ctx;
}

export function useSyncState(): SyncState {
  const { engine } = useData();
  const [state, setState] = useState(engine.state);
  useEffect(() => engine.onChange(setState), [engine]);
  return state;
}
