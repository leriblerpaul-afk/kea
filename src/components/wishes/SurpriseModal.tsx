import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming, ZoomIn } from 'react-native-reanimated';

import type { Wish, WishCategory } from '@/data/tables';
import { budgetLabel, pickRandom } from '@/lib/wishFilters';
import { useColors } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';

import { Mascot } from '../Mascot';
import { Button } from '../ui/Button';
import { Text } from '../ui/Text';

interface SurpriseModalProps {
  visible: boolean;
  wishes: Wish[];
  categoryById: Map<string, WishCategory>;
  onClose: () => void;
  onOpen: (w: Wish) => void;
}

/** « Surprends-nous » : les titres défilent de plus en plus lentement, puis une envie est tirée. */
export function SurpriseModal({ visible, wishes, categoryById, onClose, onOpen }: SurpriseModalProps) {
  const c = useColors();
  const [current, setCurrent] = useState<Wish | null>(null);
  const [rolling, setRolling] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wobble = useSharedValue(0);
  const scale = useSharedValue(1);

  const roll = () => {
    if (wishes.length === 0) return;
    setRolling(true);
    wobble.set(withRepeat(withSequence(withTiming(-8, { duration: 90 }), withTiming(8, { duration: 90 })), -1, true));
    const final = pickRandom(wishes);
    let step = 0;
    const steps = 18;
    const tick = () => {
      step++;
      if (step >= steps) {
        setCurrent(final);
        setRolling(false);
        wobble.set(withSpring(0));
        scale.set(withSequence(withSpring(1.12, { damping: 6 }), withSpring(1)));
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        return;
      }
      setCurrent(pickRandom(wishes));
      Haptics.selectionAsync().catch(() => {});
      timer.current = setTimeout(tick, 40 + step * step * 1.6);
    };
    tick();
  };

  // Le tirage démarre à l'ouverture de la fenêtre ; le minuteur est coupé à la fermeture.
  useEffect(() => {
    if (visible) return;
    if (timer.current) clearTimeout(timer.current);
  }, [visible]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const mascot = useAnimatedStyle(() => ({ transform: [{ rotate: `${wobble.value}deg` }] }));
  const card = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const cat = current?.category_id ? categoryById.get(current.category_id) : undefined;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} onShow={roll} statusBarTranslucent>
      <Pressable onPress={rolling ? undefined : onClose} style={{ flex: 1, backgroundColor: '#000000AA', justifyContent: 'center', padding: spacing.xl }} accessibilityLabel="Fermer">
        <Animated.View entering={ZoomIn.springify().damping(14)} style={{ backgroundColor: c.surface, borderRadius: radius.xl, padding: spacing.xl, alignItems: 'center', gap: spacing.md }}>
          <Animated.View style={mascot}>
            <Mascot size={110} mood={rolling ? 'curious' : 'happy'} />
          </Animated.View>
          <Text variant="caption" tone="muted">
            {rolling ? 'Le kea réfléchit…' : 'Et si vous faisiez…'}
          </Text>
          <Animated.View style={[{ minHeight: 96, justifyContent: 'center', alignItems: 'center' }, card]} accessibilityLiveRegion="polite">
            {current ? (
              <Animated.View key={rolling ? current.id : `final-${current.id}`} entering={FadeIn.duration(rolling ? 60 : 250)} style={{ alignItems: 'center', gap: 4 }}>
                {cat ? <Text style={{ fontSize: 34 }}>{cat.emoji}</Text> : null}
                <Text variant="heading" center>
                  {current.title}
                </Text>
                {!rolling && (current.location || current.budget) ? (
                  <Text tone="muted" center>
                    {[current.location, budgetLabel(current.budget)].filter(Boolean).join(' · ')}
                  </Text>
                ) : null}
              </Animated.View>
            ) : (
              <Text tone="muted" center>
                Plus aucune envie à faire : ajoutez-en !
              </Text>
            )}
          </Animated.View>
          {!rolling && current ? (
            <View style={{ alignSelf: 'stretch', gap: spacing.sm }}>
              <Button title="C'est parti !" kind="accent" onPress={() => onOpen(current)} />
              <Button title="Encore une" kind="secondary" onPress={roll} />
            </View>
          ) : null}
        </Animated.View>
      </Pressable>
    </Modal>
  );
}
