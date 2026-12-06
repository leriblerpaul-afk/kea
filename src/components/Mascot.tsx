import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';

export type MascotMood = 'happy' | 'sleepy' | 'curious';

interface MascotProps {
  size?: number;
  mood?: MascotMood;
  /** Couleurs fixes de la mascotte : elle garde ses vraies couleurs de kea quel que soit le thème. */
  accessibilityLabel?: string;
}

/**
 * Mascotte Kea : un perroquet kea stylisé (illustration originale).
 * Plumage vert olive, dessous des ailes orange vif, bec gris recourbé.
 */
export function Mascot({ size = 160, mood = 'happy', accessibilityLabel = 'Mascotte kea' }: MascotProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200" accessibilityLabel={accessibilityLabel} accessible>
      {/* ombre au sol */}
      <Ellipse cx="100" cy="186" rx="46" ry="7" fill="#000" opacity={0.08} />
      {/* queue */}
      <Path d="M70 150 L52 182 L74 176 L82 156 Z" fill="#4E5B24" />
      {/* aile orange (dessous) qui dépasse */}
      <Path d="M58 104 C40 120 40 146 56 160 C60 142 66 126 74 114 Z" fill="#F2711C" />
      {/* corps */}
      <Path
        d="M100 58 C134 58 150 86 148 118 C146 152 126 172 100 172 C74 172 58 150 60 118 C62 86 70 58 100 58 Z"
        fill="#6B7B32"
      />
      {/* ventre plus clair */}
      <Path d="M100 96 C124 96 134 120 130 142 C126 160 114 168 100 168 C88 168 80 156 80 138 C80 116 86 96 100 96 Z" fill="#8A9A48" />
      {/* écailles du plumage */}
      <G fill="none" stroke="#4E5B24" strokeWidth={2.4} strokeLinecap="round" opacity={0.55}>
        <Path d="M90 118 q5 5 10 0 q5 5 10 0" />
        <Path d="M86 134 q5 5 10 0 q5 5 10 0 q5 5 10 0" />
        <Path d="M90 150 q5 5 10 0 q5 5 10 0" />
      </G>
      {/* aile repliée */}
      <Path d="M66 100 C58 124 62 150 80 164 C84 140 84 116 78 98 Z" fill="#55642A" />
      {/* tête */}
      <Circle cx="104" cy="62" r="34" fill="#74843A" />
      {/* bec : mandibule supérieure longue et recourbée */}
      <Path d="M128 54 C150 50 160 66 152 86 C150 78 144 72 134 72 Z" fill="#5E625F" />
      <Path d="M130 70 C138 72 142 78 140 84 C134 82 130 78 128 74 Z" fill="#3F4240" />
      {/* œil */}
      {mood === 'sleepy' ? (
        <Path d="M108 58 q7 6 14 0" stroke="#1E1E1E" strokeWidth={3} fill="none" strokeLinecap="round" />
      ) : (
        <G>
          <Circle cx="115" cy="57" r="9" fill="#FFFFFF" />
          <Circle cx={mood === 'curious' ? 118 : 116} cy={mood === 'curious' ? 55 : 58} r="5" fill="#1E1E1E" />
          <Circle cx={mood === 'curious' ? 120 : 118} cy={mood === 'curious' ? 53 : 56} r="1.6" fill="#FFFFFF" />
        </G>
      )}
      {/* joue */}
      <Circle cx="104" cy="74" r="5" fill="#F2711C" opacity={mood === 'happy' ? 0.45 : 0.2} />
      {/* pattes */}
      <G stroke="#5E625F" strokeWidth={4} strokeLinecap="round">
        <Path d="M90 170 v10 M86 180 h10" />
        <Path d="M112 170 v10 M108 180 h10" />
      </G>
    </Svg>
  );
}
