/** Transforme une erreur Supabase / réseau en message clair en français. */
export function frenchError(error: unknown): string {
  const raw =
    typeof error === 'string'
      ? error
      : error && typeof error === 'object' && 'message' in error
        ? String((error as { message: unknown }).message)
        : '';
  const msg = raw.toLowerCase();

  if (!raw) return 'Une erreur inattendue est survenue.';
  if (msg.includes('network request failed') || msg.includes('fetch failed') || msg.includes('failed to fetch')) {
    return 'Pas de connexion internet. Réessayez quand le réseau revient.';
  }
  if (msg.includes('jwt expired') || msg.includes('invalid refresh token')) {
    return 'Votre session a expiré. Reconnectez-vous.';
  }
  // Messages déjà en français renvoyés par les fonctions SQL (create_couple, join_couple…)
  if (/[éèàçù]/.test(raw) || /code introuvable|espace/.test(msg)) return raw;
  return `Une erreur est survenue (${raw}).`;
}
