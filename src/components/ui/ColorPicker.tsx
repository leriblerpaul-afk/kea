import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { readableTextOn } from '@/theme/contrast';
import { useColors } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/themes';

import { Text } from './Text';
import { TextField } from './TextField';

/** Palette : 6 teintes × 5 nuances, choisies pour rester lisibles avec un texte clair ou sombre. */
export const PALETTE = [
  '#C0392B', '#E74C3C', '#F1948A', '#E2B33C', '#F5CBA7',
  '#C9822B', '#E8A33D', '#F39C12', '#F7DC6F', '#A9DFBF',
  '#4F8A3C', '#27AE60', '#58D68D', '#1ABC9C', '#76D7C4',
  '#00727E', '#3CC6C9', '#4A6FA5', '#3498DB', '#85C1E9',
  '#3B3F7A', '#6C5CE7', '#9C5BA5', '#C39BD3', '#E7A6BA',
  '#7A7F87', '#566628', '#8D6E63', '#2C3E50', '#D35400',
];

interface ColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
}

/** Sélecteur de couleur : nuancier + saisie libre d'un code hexadécimal. */
export function ColorPicker({ value, onChange }: ColorPickerProps) {
  const c = useColors();
  const [hex, setHex] = useState(value);
  const valid = /^#[0-9A-Fa-f]{6}$/.test(hex);
  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }} accessibilityRole="radiogroup">
        {PALETTE.map((col) => {
          const sel = col.toLowerCase() === value.toLowerCase();
          return (
            <Pressable
              key={col}
              accessibilityRole="radio"
              accessibilityLabel={`Couleur ${col}`}
              accessibilityState={{ checked: sel }}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                setHex(col);
                onChange(col);
              }}
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: col,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: sel ? 3 : 0,
                borderColor: c.text,
              }}>
              {sel && <Icon name="check" color={readableTextOn(col)} size={20} strokeWidth={3} />}
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <TextField
            label="Code couleur"
            value={hex}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={7}
            onChangeText={(t) => {
              const v = t.startsWith('#') ? t : `#${t}`;
              setHex(v);
              if (/^#[0-9A-Fa-f]{6}$/.test(v)) onChange(v.toUpperCase());
            }}
            error={hex.length === 7 && !valid ? 'Format attendu : #RRGGBB' : null}
          />
        </View>
        <View style={{ width: 50, height: 50, borderRadius: 14, backgroundColor: valid ? hex : value, alignItems: 'center', justifyContent: 'center' }}>
          <Text maxFontSizeMultiplier={1} style={{ color: readableTextOn(valid ? hex : value), fontWeight: '700' }}>
            Aa
          </Text>
        </View>
      </View>
    </View>
  );
}
