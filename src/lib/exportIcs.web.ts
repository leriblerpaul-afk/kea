import { categories } from '@/data/calendar';
import type { LocalStore } from '@/data/local';
import type { CalendarEvent } from '@/data/tables';

import { buildIcs } from './ics';

/** Version web : partage du fichier .ics (feuille de partage de l'iPhone) ou téléchargement. */
export async function exportCalendar(store: LocalStore, calendarName: string): Promise<number> {
  const events = (await store.query('events', '1 = 1', [], 'start_at ASC')) as CalendarEvent[];
  const cats = new Map((await categories(store)).map((c) => [c.id, c.name]));
  const ics = buildIcs(
    events.map((e) => ({ ...e, category: e.category_id ? cats.get(e.category_id) : null })),
    calendarName,
  );
  const file = new File([ics], 'tandem-calendrier.ics', { type: 'text/calendar' });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    await nav.share({ files: [file], title: 'Calendrier Tandem' });
  } else {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  return events.length;
}
