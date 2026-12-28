import { useMemo } from 'react';

import { categories, eventsBetween, shiftTemplates } from '@/data/calendar';
import { useLiveQuery } from '@/data/hooks';
import type { CalendarEvent, EventCategory, ShiftTemplate } from '@/data/tables';
import { eventDayKeys, type DateKey } from '@/lib/dates';
import { isTahiti, TAHITI } from '@/lib/tahiti';
import { useAuth } from '@/providers/AuthProvider';
import { readableTextOn } from '@/theme/contrast';

export type CalendarView = 'jour' | 'semaine' | 'mois' | 'annee';

export interface CalendarData {
  events: CalendarEvent[];
  byDay: Map<DateKey, CalendarEvent[]>;
  categoryById: Map<string, EventCategory>;
  categories: EventCategory[];
}

const EMPTY: { events: CalendarEvent[]; cats: EventCategory[]; shifts: ShiftTemplate[] } = { events: [], cats: [], shifts: [] };

/** Événements de la période affichée + catégories, relus à chaque changement. */
export function useCalendarData(from: Date, to: Date): CalendarData {
  const { events, cats, shifts } = useLiveQuery(
    ['events', 'event_categories', 'shift_templates'],
    async (store) => ({ events: await eventsBetween(store, from, to), cats: await categories(store), shifts: await shiftTemplates(store) }),
    [from.getTime(), to.getTime()],
    EMPTY,
  );
  return useMemo(() => {
    const byDay = new Map<DateKey, CalendarEvent[]>();
    // Les échéances de Tahiti après les vrais événements : elles ne doivent jamais les cacher dans la grille.
    const ordered = [...events].sort((a, b) => Number(isTahiti(a)) - Number(isTahiti(b)));
    for (const e of ordered) {
      for (const k of eventDayKeys(e.start_at, e.end_at)) {
        const list = byDay.get(k);
        if (list) list.push(e);
        else byDay.set(k, [e]);
      }
    }
    const categoryById = new Map(cats.map((c) => [c.id, c]));
    // Les créneaux de travail gardent la couleur de leur créneau type (Matin, Soir…)
    for (const t of shifts) categoryById.set(shiftKey(t.id), { id: shiftKey(t.id), name: t.name, color: t.color } as EventCategory);
    return { events, byDay, categoryById, categories: cats };
  }, [events, cats, shifts]);
}

export const shiftKey = (templateId: string) => `shift:${templateId}`;

/** Couleur d'un événement : Tahiti à part, sinon celle de son créneau type, puis de sa catégorie. */
export function eventColors(e: CalendarEvent, categoryById: Map<string, EventCategory>, fallback: string) {
  if (isTahiti(e)) return { bg: TAHITI.bg, fg: TAHITI.fg };
  const bg =
    (e.shift_template_id && categoryById.get(shiftKey(e.shift_template_id))?.color) ||
    (e.category_id && categoryById.get(e.category_id)?.color) ||
    fallback;
  return { bg, fg: readableTextOn(bg) };
}

/** Infos d'affichage des deux membres (avatar de l'auteur d'un événement). */
export function useMembers() {
  const { profile, partner, session } = useAuth();
  return useMemo(() => {
    const map = new Map<string, { name: string; avatar: string | null }>();
    if (profile) map.set(profile.id, { name: profile.display_name || 'Moi', avatar: profile.avatar_url });
    if (partner) map.set(partner.id, { name: partner.display_name || 'Ma moitié', avatar: partner.avatar_url });
    return { map, meId: session?.user.id ?? null };
  }, [profile, partner, session]);
}
