import { useData, useSyncState } from '@/data/DataProvider';
import { spacing } from '@/theme/themes';

import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Text } from './ui/Text';

function relative(iso: string | null): string {
  if (!iso) return 'jamais';
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `il y a ${h} h`;
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
}

/** État de la synchro dans Réglages. */
export function SyncCard() {
  const { engine } = useData();
  const { status, pending, lastSyncedAt } = useSyncState();
  const text =
    status === 'offline'
      ? 'Hors ligne : vos modifications sont gardées sur le téléphone et partiront au retour du réseau.'
      : status === 'error'
        ? 'La synchronisation a rencontré un problème, elle réessaiera automatiquement.'
        : pending > 0
          ? `${pending} modification${pending > 1 ? 's' : ''} en cours d'envoi.`
          : 'Tout est à jour sur les deux téléphones.';
  return (
    <Card style={{ gap: spacing.sm }}>
      <Text variant="subheading" accessibilityRole="header">
        Synchronisation
      </Text>
      <Text>{text}</Text>
      <Text variant="caption" tone="muted">
        Dernière synchro : {relative(lastSyncedAt)}
      </Text>
      <Button title="Synchroniser maintenant" kind="secondary" small loading={status === 'syncing'} onPress={() => engine.sync()} />
    </Card>
  );
}
