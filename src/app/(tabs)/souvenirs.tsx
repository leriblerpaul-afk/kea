import { EmptyState } from '@/components/ui/EmptyState';
import { Screen } from '@/components/ui/Screen';

export default function SouvenirsScreen() {
  return (
    <Screen title="Souvenirs">
      <EmptyState
        title="Pas encore de souvenir"
        message="Cochez une envie comme faite pour créer votre premier souvenir."
        mood="sleepy"
      />
    </Screen>
  );
}
