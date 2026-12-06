import { dueAt, parseReminders, reminderBody, reminderLabel, serializeReminders, upcomingReminders, type ReminderEvent } from '../reminders';

const ev = (p: Partial<ReminderEvent>): ReminderEvent => ({
  id: 'e1',
  title: 'Dentiste',
  start_at: new Date(2027, 0, 15, 14, 30).toISOString(),
  all_day: false,
  reminders: '60,1440',
  visibility: 'shared',
  owner_id: 'alice',
  ...p,
});

describe('rappels', () => {
  it('lit et écrit la liste (triée, sans doublon ni valeur invalide)', () => {
    expect(parseReminders('1440, 60,abc,60,-5,999999')).toEqual([60, 1440]);
    expect(serializeReminders([1440, 60, 60])).toBe('60,1440');
    expect(serializeReminders([])).toBeNull();
  });

  it('libellés', () => {
    expect(reminderLabel(0)).toBe("À l'heure");
    expect(reminderLabel(15)).toBe('15 min avant');
    expect(reminderLabel(180)).toBe('3 h avant');
    expect(reminderLabel(90)).toBe('1 h 30 avant');
    expect(reminderLabel(1440)).toBe('1 jour avant');
    expect(reminderLabel(5 * 1440)).toBe('5 jours avant');
    expect(reminderLabel(7 * 1440)).toBe('1 semaine avant');
  });

  it('toute la journée : calé sur 9 h (la veille pour « 1 jour avant »)', () => {
    const start = new Date(2027, 0, 15).toISOString();
    expect(dueAt(start, true, 1440)).toEqual(new Date(2027, 0, 14, 9));
    expect(dueAt(start, true, 0)).toEqual(new Date(2027, 0, 15, 9));
  });

  it('texte de la notification', () => {
    const start = new Date(2027, 0, 15, 14, 30).toISOString();
    expect(reminderBody(start, false, 60)).toBe('Dans 1 h · 14:30');
    expect(reminderBody(start, false, 1440)).toBe('Demain · 14:30');
    expect(reminderBody(start, true, 5 * 1440)).toBe('Dans 5 jours · toute la journée');
  });

  it("programme les rappels à venir : communs + mes perso, pas les perso de l'autre", () => {
    const now = new Date(2027, 0, 14, 12);
    const list = upcomingReminders(
      [ev({}), ev({ id: 'perso-moi', visibility: 'personal', owner_id: 'alice' }), ev({ id: 'perso-bob', visibility: 'personal', owner_id: 'bob' }), ev({ id: 'supprime', deleted_at: 'x' })],
      { meId: 'alice', now },
    );
    // le rappel « 1 jour avant » (14 janvier 14:30) est encore à venir, « 1 h avant » aussi
    expect(list.map((r) => r.key)).toEqual(['e1:1440', 'perso-moi:1440', 'e1:60', 'perso-moi:60']);
    expect(upcomingReminders([ev({})], { meId: 'alice', now: new Date(2027, 0, 15, 14) })).toEqual([]);
  });
});
