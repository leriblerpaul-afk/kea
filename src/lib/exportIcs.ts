import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { categories } from '@/data/calendar';
import type { LocalStore } from '@/data/local';
import type { CalendarEvent } from '@/data/tables';

import { buildIcs } from './ics';

/** Exporte tout le calendrier en .ics et ouvre la feuille de partage du téléphone. Renvoie le nombre d'événements. */
export async function exportCalendar(store: LocalStore, calendarName: string): Promise<number> {
  const events = (await store.query('events', '1 = 1', [], 'start_at ASC')) as CalendarEvent[];
  const cats = new Map((await categories(store)).map((c) => [c.id, c.name]));
  const ics = buildIcs(
    events.map((e) => ({ ...e, category: e.category_id ? cats.get(e.category_id) : null })),
    calendarName,
  );
  const file = new File(Paths.cache, 'tandem-calendrier.ics');
  if (file.exists) file.delete();
  file.create();
  file.write(ics);
  await Sharing.shareAsync(file.uri, { mimeType: 'text/calendar', UTI: 'public.calendar-event', dialogTitle: 'Exporter le calendrier' });
  return events.length;
}
