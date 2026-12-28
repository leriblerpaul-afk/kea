import { Pressable, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import type { CalendarEvent, EventCategory } from '@/data/tables';
import { formatTime, sameDay } from '@/lib/dates';
import { isTahiti, TAHITI } from '@/lib/tahiti';
import { useColors } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';

import { Avatar } from '../Avatar';
import { Icon } from '../Icon';
import { Text } from '../ui/Text';
import { Fleurs } from './Fleurs';
import { eventColors, shiftKey } from './useCalendar';

interface EventCardProps {
  event: CalendarEvent;
  day: Date;
  categoryById: Map<string, EventCategory>;
  author?: { name: string; avatar: string | null };
  index?: number;
  onPress: () => void;
}

export function timeLabel(e: CalendarEvent, day: Date): string {
  if (e.all_day) return 'Toute la journée';
  const s = new Date(e.start_at);
  const end = new Date(e.end_at);
  const startTxt = sameDay(s, day) ? formatTime(s) : 'veille';
  const endTxt = sameDay(end, day) || end.getTime() <= day.getTime() + 86400000 ? formatTime(end) : 'lendemain';
  return `${startTxt} – ${endTxt}${!sameDay(s, end) && sameDay(s, day) ? ' (lendemain)' : ''}`;
}

/** Ligne d'agenda : bande de couleur de la catégorie, horaire, titre, auteur. */
export function EventCard({ event, day, categoryById, author, index = 0, onPress }: EventCardProps) {
  const c = useColors();
  const { bg } = eventColors(event, categoryById, c.primary);
  const cat =
    (event.shift_template_id && categoryById.get(shiftKey(event.shift_template_id))) ||
    (event.category_id ? categoryById.get(event.category_id) : undefined);
  const tahiti = isTahiti(event);
  const time = tahiti ? 'À faire au plus tard ce jour' : timeLabel(event, day);
  const ink = tahiti ? { color: TAHITI.fg } : undefined;
  return (
    <Animated.View entering={FadeInDown.delay(index * 40).duration(250)}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${event.title}, ${time}${cat ? `, ${cat.name}` : ''}${event.visibility === 'personal' ? ', perso' : ''}${author ? `, ajouté par ${author.name}` : ''}`}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          padding: spacing.md,
          borderRadius: radius.md,
          backgroundColor: tahiti ? TAHITI.bg : c.surface,
          overflow: 'hidden',
          opacity: pressed ? 0.8 : 1,
          borderWidth: 1,
          borderColor: tahiti ? TAHITI.bg : c.border,
        })}>
        {tahiti ? <Fleurs height={58} count={2} /> : null}
        <View style={{ width: 5, alignSelf: 'stretch', borderRadius: 3, backgroundColor: tahiti ? TAHITI.fleur : bg }} />
        <View style={{ flex: 1, gap: 2, paddingRight: tahiti ? 104 : 0 }}>
          <Text variant="label" numberOfLines={2} style={ink}>
            {event.title}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' }}>
            <Text variant="caption" tone="muted" style={ink}>
              {time}
            </Text>
            {cat ? (
              <Text variant="caption" tone="muted">
                · {cat.name}
              </Text>
            ) : null}
            {event.visibility === 'personal' ? (
              <Text variant="caption" tone="muted">
                · perso
              </Text>
            ) : null}
            {event.wish_id ? <Icon name="link" size={14} color={c.textMuted} /> : null}
          </View>
        </View>
        {author && !tahiti ? <Avatar name={author.name} url={author.avatar} size={26} /> : null}
      </Pressable>
    </Animated.View>
  );
}
