// Calendar files for the guest. Format: RFC 5545 https://datatracker.ietf.org/doc/html/rfc5545
// Google Calendar "add event" link (calendar/render?action=TEMPLATE): widely used, but Google publishes no
// official doc page for it. If it ever breaks, the .ics download still works.

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
// RFC 5545 text: escape backslash, ; and , ; any line break becomes \n; other control characters are dropped.
// eslint-disable-next-line no-control-regex
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r\n?|\n/g, '\\n').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '').replace(/[,;]/g, (c) => `\\${c}`)
/** Fold lines longer than 75 octets (RFC 5545 3.1). */
const fold = (line: string) => {
  const bytes = new TextEncoder().encode(line)
  if (bytes.length <= 75) return line
  const out: string[] = []
  let cur = ''
  for (const ch of line) {
    if (new TextEncoder().encode(cur + ch).length > (out.length ? 74 : 75)) { out.push(cur); cur = '' }
    cur += ch
  }
  out.push(cur)
  return out.join('\r\n ')
}

export interface CalendarEvent {
  uid: string
  start: Date
  end: Date
  title: string
  description: string
  location?: string
}

export function icsFile(e: CalendarEvent): string {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Avasara//Booking//EN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${e.uid}@avasara`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(e.start)}`,
    `DTEND:${stamp(e.end)}`,
    `SUMMARY:${esc(e.title)}`,
    `DESCRIPTION:${esc(e.description)}`,
    ...(e.location ? [`LOCATION:${esc(e.location)}`] : []),
    // One reminder, an hour before. https://datatracker.ietf.org/doc/html/rfc5545#section-3.6.6
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(e.title)}`,
    'TRIGGER:-PT1H',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].map(fold).join('\r\n')
}

export function googleCalendarUrl(e: CalendarEvent): string {
  const p = new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates: `${stamp(e.start)}/${stamp(e.end)}`, details: e.description, ...(e.location ? { location: e.location } : {}) })
  return `https://calendar.google.com/calendar/render?${p}`
}
