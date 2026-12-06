import { Storage } from 'expo-sqlite/kv-store';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import { DEFAULT_THEME, isThemeId, THEMES, type Theme, type ThemeId } from './themes';

const STORAGE_KEY = 'kea.theme';

interface ThemeContextValue {
  theme: Theme;
  setThemeId: (id: ThemeId) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readStoredTheme(): ThemeId {
  try {
    const stored = Storage.getItemSync(STORAGE_KEY);
    return isThemeId(stored) ? stored : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [themeId, setThemeIdState] = useState<ThemeId>(readStoredTheme);

  const setThemeId = useCallback((id: ThemeId) => {
    setThemeIdState(id);
    try {
      Storage.setItemSync(STORAGE_KEY, id);
    } catch {
      // stockage indisponible : le thème reste valable pour la session
    }
  }, []);

  const value = useMemo(() => ({ theme: THEMES[themeId], setThemeId }), [themeId, setThemeId]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme doit être utilisé dans ThemeProvider');
  return ctx;
}

export function useColors() {
  return useTheme().theme.colors;
}
