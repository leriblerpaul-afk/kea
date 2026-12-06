// Version web du stockage clé/valeur : localStorage du navigateur, même interface que expo-sqlite/kv-store.
function ls(): globalThis.Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export const Storage = {
  getItemSync: (key: string): string | null => ls()?.getItem(key) ?? null,
  setItemSync: (key: string, value: string): void => ls()?.setItem(key, value),
  removeItemSync: (key: string): void => ls()?.removeItem(key),
  getItem: async (key: string): Promise<string | null> => ls()?.getItem(key) ?? null,
  setItem: async (key: string, value: string): Promise<void> => ls()?.setItem(key, value),
  removeItem: async (key: string): Promise<void> => ls()?.removeItem(key),
};
