/** Génération d'un fichier iCalendar (.ics) lisible par Google Agenda, Apple Calendrier, Outlook… */

export interface IcsEvent {
  id: string;
  title: string;
  start_at: string;
  end_at: string;
  all_day: boolean;
  notes?: string | null;
  category?: string | null;
  updated_at?: string | null;
}

const pad = (n: number) => String(n).padStart(2, '0');

function utcStamp(iso: string): string {
  const d = new Date(iso);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

function localDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
}

export function escapeText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\;');
}

/** Coupe les lignes de plus de 75 caractères (RFC 5545). */
export function fold(line: string): string {
  if (line.length <= 75) return line;
  const parts = [line.slice(0, 75)];
  for (let i = 75; i < line.length; i += 74) parts.push(' ' + line.slice(i, i + 74));
  return parts.join('\r\n');
}

export function buildIcs(events: IcsEvent[], calendarName = 'Tandem'): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Tandem//Calendrier partagé//FR',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${escapeText(calendarName)}`,
  ];
  for (const e of events) {
    lines.push('BEGIN:VEVENT', `UID:${e.id}@kea`, `DTSTAMP:${utcStamp(e.updated_at ?? new Date().toISOString())}`);
    if (e.all_day) {
      lines.push(`DTSTART;VALUE=DATE:${localDate(e.start_at)}`, `DTEND;VALUE=DATE:${localDate(e.end_at)}`);
    } else {
      lines.push(`DTSTART:${utcStamp(e.start_at)}`, `DTEND:${utcStamp(e.end_at)}`);
    }
    lines.push(`SUMMARY:${escapeText(e.title)}`);
    if (e.notes) lines.push(`DESCRIPTION:${escapeText(e.notes)}`);
    if (e.category) lines.push(`CATEGORIES:${escapeText(e.category)}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
