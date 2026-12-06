import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { Icon } from '@/components/Icon';
import { Button } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Segmented';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { MAX_REMINDER_MINUTES, REMINDER_PRESETS, reminderLabel } from '@/lib/reminders';
import { useColors } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';

type Unit = 'min' | 'h' | 'j';
const FACTOR: Record<Unit, number> = { min: 1, h: 60, j: 1440 };

/** Choix de plusieurs rappels : raccourcis + durée personnalisée. */
export function ReminderPicker({ value, onChange, allDay = false }: { value: number[]; onChange: (v: number[]) => void; allDay?: boolean }) {
  const c = useColors();
  const [custom, setCustom] = useState(false);
  const [amount, setAmount] = useState('2');
  const [unit, setUnit] = useState<Unit>('h');

  const toggle = (m: number) => onChange(value.includes(m) ? value.filter((x) => x !== m) : [...value, m].sort((a, b) => a - b));
  const chips = [...new Set([...REMINDER_PRESETS, ...value])].sort((a, b) => a - b);
  const customMinutes = Math.round(Number(amount.replace(',', '.')) * FACTOR[unit]);
  const customValid = Number.isFinite(customMinutes) && customMinutes > 0 && customMinutes <= MAX_REMINDER_MINUTES;

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {chips.map((m) => {
          const sel = value.includes(m);
          return (
            <Animated.View key={m} layout={LinearTransition}>
              <Pressable
                onPress={() => toggle(m)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: sel }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  paddingHorizontal: spacing.md,
                  paddingVertical: 8,
                  borderRadius: radius.pill,
                  backgroundColor: sel ? c.primary : c.surfaceAlt,
                }}>
                {sel ? <Icon name="check" size={14} color={c.onPrimary} strokeWidth={3} /> : null}
                <Text variant="caption" style={{ fontWeight: '600', color: sel ? c.onPrimary : c.text }}>
                  {reminderLabel(m, allDay)}
                </Text>
              </Pressable>
            </Animated.View>
          );
        })}
        <Pressable
          onPress={() => setCustom((v) => !v)}
          accessibilityRole="button"
          accessibilityLabel="Rappel personnalisé"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: spacing.md, paddingVertical: 8, borderRadius: radius.pill, borderWidth: 1, borderStyle: 'dashed', borderColor: c.border }}>
          <Icon name="plus" size={14} color={c.textMuted} />
          <Text variant="caption" tone="muted" style={{ fontWeight: '600' }}>
            Autre
          </Text>
        </Pressable>
      </View>
      {custom ? (
        <Animated.View entering={FadeIn} style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end' }}>
            <View style={{ width: 90 }}>
              <TextField label="Durée" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" maxLength={4} />
            </View>
            <View style={{ flex: 1 }}>
              <Segmented
                options={[
                  { value: 'min', label: 'min' },
                  { value: 'h', label: 'heures' },
                  { value: 'j', label: 'jours' },
                ]}
                value={unit}
                onChange={setUnit}
              />
            </View>
          </View>
          <Button
            title={customValid ? `Ajouter « ${reminderLabel(customMinutes, allDay)} »` : 'Entre 1 minute et 30 jours'}
            small
            kind="secondary"
            disabled={!customValid}
            onPress={() => {
              if (!value.includes(customMinutes)) onChange([...value, customMinutes].sort((a, b) => a - b));
              setCustom(false);
            }}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}
