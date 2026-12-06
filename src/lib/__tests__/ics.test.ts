import { buildIcs, escapeText, fold } from '../ics';

describe('export .ics', () => {
  it('écrit les événements avec heure en UTC et les journées entières en dates', () => {
    const ics = buildIcs([
      {
        id: 'e1',
        title: 'Resto, puis ciné',
        start_at: new Date(2026, 11, 12, 19, 30).toISOString(),
        end_at: new Date(2026, 11, 12, 22).toISOString(),
        all_day: false,
        category: 'Activités extérieures',
        updated_at: '2026-12-01T10:00:00.000Z',
      },
      {
        id: 'e2',
        title: 'Vacances',
        start_at: new Date(2026, 11, 24).toISOString(),
        end_at: new Date(2026, 11, 27).toISOString(),
        all_day: true,
      },
    ]);
    expect(ics).toContain('DTSTART:20261212T183000Z'); // 19 h 30 à Paris = 18 h 30 UTC
    expect(ics).toContain('SUMMARY:Resto\\, puis ciné');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261224');
    expect(ics).toContain('DTEND;VALUE=DATE:20261227');
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.trim().endsWith('END:VCALENDAR')).toBe(true);
  });

  it('échappe et plie le texte', () => {
    expect(escapeText('a;b\nc')).toBe('a\;b\\nc');
    const long = 'DESCRIPTION:' + 'x'.repeat(200);
    expect(fold(long).split('\r\n').every((l) => l.length <= 75)).toBe(true);
  });
});
