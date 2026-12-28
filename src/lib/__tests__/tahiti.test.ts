import type { CalendarEvent } from '@/data/tables';
import { contrastRatio } from '@/theme/contrast';

import { dueAt, parseReminders, upcomingReminders } from '../reminders';
import { isTahiti, TAHITI, TAHITI_LOT } from '../tahiti';

const e = { id: 'e', title: '🌺 Demander un ESTA', start_at: '2028-03-04T00:00:00', all_day: true, reminders: '1440,7200', visibility: 'shared', owner_id: null, batch_id: TAHITI_LOT, category_id: null, shift_template_id: null } as unknown as CalendarEvent;

describe('échéances de Tahiti', () => {
  it('se distinguent par leur lot, sur une couleur lisible', () => {
    expect(isTahiti(e)).toBe(true);
    expect(isTahiti({ batch_id: null })).toBe(false);
    expect(contrastRatio(TAHITI.bg, TAHITI.fg)).toBeGreaterThanOrEqual(4.5);
  });
  it('rappellent les deux personnes 5 jours avant et la veille, à 9 h', () => {
    const due = upcomingReminders([e], { meId: 'x', now: new Date('2028-02-20T12:00:00') });
    expect(due.map((d) => [d.at.getDate(), d.at.getHours()])).toEqual([[28, 9], [3, 9]]);
    expect(parseReminders(e.reminders).map((m) => dueAt(e.start_at, true, m).getHours())).toEqual([9, 9]);
  });
});
