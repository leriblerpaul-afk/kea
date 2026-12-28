import { router } from 'expo-router';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Text } from '@/components/ui/Text';
import type { CalendarEvent } from '@/data/tables';
import { capitalize, formatLongDate } from '@/lib/dates';
import { parseReminders, reminderLabel } from '@/lib/reminders';
import { TAHITI, TERE_URL } from '@/lib/tahiti';
import { useColors } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';

import { Fleurs } from './Fleurs';

/** Une échéance du voyage se lit ici et se change dans Tere : une seule source, jamais deux dates différentes. */
export function EcheanceTahiti({ event, onRemove }: { event: CalendarEvent; onRemove: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: c.background, paddingTop: insets.top + spacing.sm }}>
      <Pressable onPress={() => router.back()} accessibilityRole="button" hitSlop={10} style={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, alignSelf: 'flex-start' }}>
        <Text tone="primary">Fermer</Text>
      </Pressable>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xxl }}>
        <View style={{ backgroundColor: TAHITI.bg, borderRadius: radius.lg, overflow: 'hidden', padding: spacing.lg, paddingBottom: 84, gap: spacing.sm }}>
          <Text variant="heading" accessibilityRole="header" style={{ color: TAHITI.fg }}>
            {event.title}
          </Text>
          <Text style={{ color: TAHITI.fg }}>À faire avant le {formatLongDate(new Date(event.start_at))}</Text>
          <View style={{ position: 'absolute', right: 0, bottom: 0, height: 72, width: 300 }}>
            <Fleurs height={72} count={4} />
          </View>
        </View>
        {event.notes ? <Text>{event.notes}</Text> : null}
        <Card style={{ gap: spacing.xs }}>
          <Text variant="label">Rappels, pour vous deux</Text>
          {parseReminders(event.reminders).map((m) => (
            <Text key={m} tone="muted">
              {capitalize(reminderLabel(m, true))}, à 9 h
            </Text>
          ))}
        </Card>
        <Button title="Ouvrir dans Tere" onPress={() => Linking.openURL(TERE_URL).catch(() => {})} />
        <Button title="Retirer du calendrier" kind="ghost" onPress={onRemove} />
      </ScrollView>
    </View>
  );
}
