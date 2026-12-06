/**
 * Les 5 thèmes de Tandem. Chaque utilisateur choisit le sien dans Réglages.
 * Les paires texte / fond sont vérifiées par un test de contraste (WCAG AA).
 */

export type ThemeId = 'kea' | 'jura' | 'polynesie' | 'nuit' | 'pastel';

export interface ThemeColors {
  /** Fond général des écrans */
  background: string;
  /** Cartes, feuilles, barre d'onglets */
  surface: string;
  /** Surface secondaire (champs, puces non sélectionnées) */
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  /** Couleur principale (boutons, sélection) */
  primary: string;
  /** Texte posé sur la couleur principale */
  onPrimary: string;
  /** Couleur d'accent (favoris, compteur, mise en avant) */
  accent: string;
  /** Texte posé sur la couleur d'accent */
  onAccent: string;
  danger: string;
  onDanger: string;
  success: string;
  shadow: string;
}

export interface Theme {
  id: ThemeId;
  name: string;
  description: string;
  dark: boolean;
  colors: ThemeColors;
}

export const THEMES: Record<ThemeId, Theme> = {
  kea: {
    id: 'kea',
    name: 'Olive',
    description: 'Vert olive et orange vif',
    dark: false,
    colors: {
      background: '#F6F4EC',
      surface: '#FFFFFF',
      surfaceAlt: '#ECEADF',
      border: '#DEDBCB',
      text: '#1F2414',
      textMuted: '#585F4A',
      primary: '#566628',
      onPrimary: '#FFFFFF',
      accent: '#F2711C',
      onAccent: '#1F1300',
      danger: '#B3261E',
      onDanger: '#FFFFFF',
      success: '#2E7D32',
      shadow: '#2B3010',
    },
  },
  jura: {
    id: 'jura',
    name: 'Jura',
    description: 'Vert forêt et crème',
    dark: false,
    colors: {
      background: '#F4EEDC',
      surface: '#FFFBF0',
      surfaceAlt: '#EAE2CA',
      border: '#DCD2B4',
      text: '#1D2A1F',
      textMuted: '#4F5A4C',
      primary: '#2F5D3A',
      onPrimary: '#FFFBF0',
      accent: '#C9A44C',
      onAccent: '#231A05',
      danger: '#A3312A',
      onDanger: '#FFFFFF',
      success: '#2F5D3A',
      shadow: '#1D2A1F',
    },
  },
  polynesie: {
    id: 'polynesie',
    name: 'Polynésie',
    description: 'Turquoise lagon et sable',
    dark: false,
    colors: {
      background: '#F7F1E6',
      surface: '#FFFDF8',
      surfaceAlt: '#EFE5D3',
      border: '#E2D5BC',
      text: '#10302F',
      textMuted: '#4A5F5D',
      primary: '#00727E',
      onPrimary: '#FFFFFF',
      accent: '#3CC6C9',
      onAccent: '#062A2B',
      danger: '#B3261E',
      onDanger: '#FFFFFF',
      success: '#00727E',
      shadow: '#0B3A3D',
    },
  },
  nuit: {
    id: 'nuit',
    name: 'Nuit étoilée',
    description: 'Mode sombre bleu nuit et doré',
    dark: true,
    colors: {
      background: '#0B1530',
      surface: '#14234A',
      surfaceAlt: '#1C2E5C',
      border: '#2A3D6E',
      text: '#F4EEDC',
      textMuted: '#AEB8D2',
      primary: '#E3B341',
      onPrimary: '#1A1405',
      accent: '#F5D27A',
      onAccent: '#1A1405',
      danger: '#FF8A80',
      onDanger: '#2A0603',
      success: '#8BD69A',
      shadow: '#000000',
    },
  },
  pastel: {
    id: 'pastel',
    name: 'Pastel',
    description: 'Rose poudré et lavande',
    dark: false,
    colors: {
      background: '#FBF5F7',
      surface: '#FFFFFF',
      surfaceAlt: '#F3E8EE',
      border: '#E9D7E0',
      text: '#33212D',
      textMuted: '#6B5465',
      primary: '#E7A6BA',
      onPrimary: '#3A1F2C',
      accent: '#B8A6E3',
      onAccent: '#241A40',
      danger: '#B3261E',
      onDanger: '#FFFFFF',
      success: '#4D7C5B',
      shadow: '#5B3A4C',
    },
  },
};

export const THEME_ORDER: ThemeId[] = ['kea', 'jura', 'polynesie', 'nuit', 'pastel'];

export const DEFAULT_THEME: ThemeId = 'kea';

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && value in THEMES;
}

export const radius = { sm: 10, md: 16, lg: 24, xl: 32, pill: 999 } as const;
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
