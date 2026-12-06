import type { ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { SlideInLeft, SlideInRight, SlideOutLeft, SlideOutRight } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

interface SwipePagerProps {
  /** Identifiant de la période affichée : le changer déclenche l'animation */
  pageKey: string;
  /** +1 = période suivante (arrive par la droite), -1 = précédente */
  direction: 1 | -1;
  onSwipe: (dir: 1 | -1) => void;
  children: ReactNode;
  style?: ViewStyle;
}

/** Glisser à gauche / à droite pour changer de période, avec une transition qui suit le sens du geste. */
export function SwipePager({ pageKey, direction, onSwipe, children, style }: SwipePagerProps) {
  const pan = usePanGesture({
    activeOffsetX: [-24, 24],
    failOffsetY: [-18, 18],
    onDeactivate: (e) => {
      'worklet';
      if (e.canceled) return;
      if (Math.abs(e.translationX) > 60 || Math.abs(e.velocityX) > 500) {
        scheduleOnRN(onSwipe, e.translationX < 0 ? 1 : -1);
      }
    },
  });

  const entering = (direction === 1 ? SlideInRight : SlideInLeft).springify().damping(20).stiffness(180);
  const exiting = (direction === 1 ? SlideOutLeft : SlideOutRight).duration(220);

  return (
    <GestureDetector gesture={pan}>
      <View style={[{ overflow: 'hidden' }, style]}>
        <Animated.View key={pageKey} entering={entering} exiting={exiting} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
          {children}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}
