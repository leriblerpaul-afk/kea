import { EmptyState } from '@/components/ui/EmptyState';
import { Screen } from '@/components/ui/Screen';

export default function EnviesScreen() {
  return (
    <Screen title="10 000 choses" subtitle="à faire à deux">
      <EmptyState title="La liste arrive bientôt" message="Toutes vos envies, rangées par catégorie." mood="happy" />
    </Screen>
  );
}
