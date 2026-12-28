import { View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { TAHITI } from '@/lib/tahiti';

const PETALE = 'M0-2C-6-8-6-17 0-21 6-17 6-8 0-2Z';

function Fleur({ x, y, size, turn = 0 }: { x: number; y: number; size: number; turn?: number }) {
  return (
    <G transform={`translate(${x} ${y}) scale(${size / 42}) rotate(${turn})`}>
      {[0, 72, 144, 216, 288].map((a) => (
        <Path key={a} d={PETALE} fill={TAHITI.fleur} transform={`rotate(${a})`} />
      ))}
      <Circle r={4.5} fill={TAHITI.coeur} />
    </G>
  );
}

/** Semis de fleurs calé à droite : la marque des échéances de Tahiti. */
export function Fleurs({ height, count = 3 }: { height: number; count?: number }) {
  const step = height * 0.95;
  const width = step * count;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', right: 0, top: 0, height, width }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={width} height={height}>
        {Array.from({ length: count }, (_, i) => (
          <Fleur key={i} x={step * (i + 0.5)} y={height * (i % 2 ? 0.62 : 0.4)} size={height * (i % 2 ? 0.72 : 0.9)} turn={i * 25} />
        ))}
      </Svg>
    </View>
  );
}
