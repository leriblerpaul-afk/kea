import { useEffect, useState } from 'react';
import { Pressable, View, type AlertButton, type AlertOptions } from 'react-native';
import Animated, { FadeIn, FadeOut, ZoomIn } from 'react-native-reanimated';

import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { useColors } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';

/**
 * Version web : Alert.alert de React Native ne fait rien dans un navigateur, donc les
 * confirmations (supprimer un événement, une envie…) ne s'ouvraient pas sur iPhone.
 * On affiche à la place une fenêtre aux couleurs de l'app.
 */
interface Pending {
  id: number;
  title: string;
  message?: string;
  buttons: AlertButton[];
  options?: AlertOptions;
}

let nextId = 1;
let queue: Pending[] = [];
const listeners = new Set<(q: Pending[]) => void>();
const emit = () => listeners.forEach((l) => l(queue));

export const Alert = {
  alert(title: string, message?: string, buttons?: AlertButton[], options?: AlertOptions) {
    queue = [...queue, { id: nextId++, title, message, buttons: buttons?.length ? buttons : [{ text: 'OK' }], options }];
    emit();
  },
};

function close(p: Pending, button?: AlertButton) {
  queue = queue.filter((q) => q.id !== p.id);
  emit();
  if (button) button.onPress?.();
  else p.options?.onDismiss?.();
}

export function AlertHost() {
  const c = useColors();
  const [items, setItems] = useState(queue);
  useEffect(() => {
    listeners.add(setItems);
    return () => {
      listeners.delete(setItems);
    };
  }, []);

  const current = items[0];
  if (!current) return null;
  const cancel = current.buttons.find((b) => b.style === 'cancel');
  // Actions d'abord, « Annuler » en dernier (comme sur iPhone).
  const ordered = [...current.buttons.filter((b) => b !== cancel), ...(cancel ? [cancel] : [])];

  return (
    <Animated.View
      key={current.id}
      entering={FadeIn.duration(150)}
      exiting={FadeOut.duration(120)}
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: spacing.xl }}>
      <Pressable
        accessibilityLabel="Fermer"
        onPress={() => (cancel ? close(current, cancel) : current.options?.cancelable ? close(current) : undefined)}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#0006' }}
      />
      <Animated.View
        entering={ZoomIn.springify().damping(18)}
        accessibilityRole="alert"
        style={{ width: '100%', maxWidth: 340, backgroundColor: c.surface, borderRadius: radius.lg, padding: spacing.xl, gap: spacing.md }}>
        <Text variant="heading" style={{ textAlign: 'center' }}>
          {current.title}
        </Text>
        {current.message ? (
          <Text tone="muted" style={{ textAlign: 'center' }}>
            {current.message}
          </Text>
        ) : null}
        <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
          {ordered.map((b, i) => (
            <Button
              key={i}
              title={b.text ?? 'OK'}
              kind={b.style === 'cancel' ? 'ghost' : b.style === 'destructive' ? 'danger' : 'primary'}
              onPress={() => close(current, b)}
            />
          ))}
        </View>
      </Animated.View>
    </Animated.View>
  );
}
