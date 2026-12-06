import { EmptyState } from '@/components/ui/EmptyState';
import { Screen } from '@/components/ui/Screen';

export default function CalendrierScreen() {
  return (
    <Screen title="Calendrier">
      <EmptyState title="Rien de prévu pour l'instant" message="Vos événements partagés apparaîtront ici." />
    </Screen>
  );
}
