import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IconName =
  | 'calendar'
  | 'list'
  | 'photo'
  | 'settings'
  | 'plus'
  | 'heart'
  | 'heart-outline'
  | 'check'
  | 'search'
  | 'close'
  | 'chevron-left'
  | 'chevron-right'
  | 'dice'
  | 'trash'
  | 'edit'
  | 'filter'
  | 'pin'
  | 'clock'
  | 'share'
  | 'link'
  | 'bell';

interface IconProps {
  name: IconName;
  size?: number;
  color: string;
  strokeWidth?: number;
}

/** Jeu d'icônes au trait, dessinées pour Tandem (pas de police d'icônes à charger). */
export function Icon({ name, size = 24, color, strokeWidth = 2 }: IconProps) {
  const p = { stroke: color, strokeWidth, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      {name === 'calendar' && (
        <>
          <Rect x="3" y="5" width="18" height="16" rx="4" {...p} />
          <Path d="M3 10h18M8 3v4M16 3v4" {...p} />
          <Circle cx="12" cy="15" r="1.5" fill={color} />
        </>
      )}
      {name === 'list' && (
        <>
          <Path d="M12 3l2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 15.4 7.2 17.9l.9-5.4L4.2 8.7l5.4-.8z" {...p} />
          <Path d="M5 21h14" {...p} />
        </>
      )}
      {name === 'photo' && (
        <>
          <Rect x="3" y="4" width="18" height="16" rx="4" {...p} />
          <Circle cx="9" cy="10" r="2" {...p} />
          <Path d="M21 16l-5-5-9 9" {...p} />
        </>
      )}
      {name === 'settings' && (
        <>
          <Circle cx="12" cy="12" r="3" {...p} />
          <Path
            d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"
            {...p}
          />
        </>
      )}
      {name === 'plus' && <Path d="M12 5v14M5 12h14" {...p} />}
      {(name === 'heart' || name === 'heart-outline') && (
        <Path
          d="M12 20s-7-4.4-9.2-9A4.8 4.8 0 0 1 12 6.6 4.8 4.8 0 0 1 21.2 11C19 15.6 12 20 12 20z"
          {...p}
          fill={name === 'heart' ? color : 'none'}
        />
      )}
      {name === 'check' && <Path d="M5 12.5l4.5 4.5L19 7.5" {...p} />}
      {name === 'search' && (
        <>
          <Circle cx="11" cy="11" r="7" {...p} />
          <Path d="M20 20l-3.5-3.5" {...p} />
        </>
      )}
      {name === 'close' && <Path d="M6 6l12 12M18 6L6 18" {...p} />}
      {name === 'chevron-left' && <Path d="M15 5l-7 7 7 7" {...p} />}
      {name === 'chevron-right' && <Path d="M9 5l7 7-7 7" {...p} />}
      {name === 'dice' && (
        <>
          <Rect x="4" y="4" width="16" height="16" rx="4" {...p} />
          <Circle cx="9" cy="9" r="1.3" fill={color} />
          <Circle cx="15" cy="15" r="1.3" fill={color} />
          <Circle cx="15" cy="9" r="1.3" fill={color} />
          <Circle cx="9" cy="15" r="1.3" fill={color} />
        </>
      )}
      {name === 'trash' && <Path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" {...p} />}
      {name === 'edit' && <Path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" {...p} />}
      {name === 'filter' && <Path d="M4 6h16M7 12h10M10 18h4" {...p} />}
      {name === 'pin' && (
        <>
          <Path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" {...p} />
          <Circle cx="12" cy="9.5" r="2.5" {...p} />
        </>
      )}
      {name === 'clock' && (
        <>
          <Circle cx="12" cy="12" r="9" {...p} />
          <Path d="M12 7v5l3 2" {...p} />
        </>
      )}
      {name === 'bell' && (
        <>
          <Path d="M6 10a6 6 0 0 1 12 0c0 4 1.5 6 2 7H4c.5-1 2-3 2-7z" {...p} />
          <Path d="M10 20a2 2 0 0 0 4 0" {...p} />
        </>
      )}
      {name === 'share' && <Path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" {...p} />}
      {name === 'link' && (
        <Path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" {...p} />
      )}
    </Svg>
  );
}
