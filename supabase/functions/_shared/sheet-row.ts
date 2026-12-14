// One booking as a row of the host's "Avasara bookings" sheet. Final layout (owner, 14 Dec 2026), Booking ID first:
// A Booking ID | B Date | C Start | D End | E Duration (min) | F Meeting | G Guest | H Email | I Phone | J Status |
// K Notes | L Meet link | M Source | N Booked at | O Last updated
// Written with valueInputOption USER_ENTERED so dates, times and numbers are real values (sortable, filterable);
// every free-text cell gets a leading apostrophe, which forces plain text: guest input can never run as a formula.
export const SHEET_HEADER = ['Booking ID', 'Date', 'Start', 'End', 'Duration (min)', 'Meeting', 'Guest', 'Email', 'Phone', 'Status', 'Notes', 'Meet link', 'Source', 'Booked at', 'Last updated']
export const STATUS_COL = 'J'
export const UPDATED_COL = 'O'

export interface SheetBooking {
  id: string; status: string; start: string; end: string; timeZone: string; meeting: string
  guestName: string; guestEmail: string; guestPhone: string | null; notes: string | null; meetUrl: string | null
  source: string | null; createdAt: string; updatedAt: string
}

/** Text that Sheets must keep exactly as typed (never a formula, number or date). */
export const asText = (v: string | null | undefined) => (v ? `'${v}` : '')
export const statusLabel = (s: string) => (s === 'failed' || s === 'cancelled' ? 'Cancelled' : s === 'pending' ? 'Pending' : 'Confirmed')

/** "2026-12-15 09:00"-style parts in the host's time zone (Sheets reads these as real dates/times). */
export function localParts(iso: string, timeZone: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(iso)).map((x) => [x.type, x.value]))
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }
}

export function sheetRow(b: SheetBooking): string[] {
  const s = localParts(b.start, b.timeZone), e = localParts(b.end, b.timeZone)
  const booked = localParts(b.createdAt, b.timeZone), updated = localParts(b.updatedAt, b.timeZone)
  const minutes = Math.round((new Date(b.end).getTime() - new Date(b.start).getTime()) / 60000)
  return [
    asText(b.id), s.date, s.time, e.time, String(minutes), asText(b.meeting), asText(b.guestName), asText(b.guestEmail),
    asText(b.guestPhone), statusLabel(b.status), asText(b.notes), asText(b.meetUrl), asText(b.source),
    `${booked.date} ${booked.time}`, `${updated.date} ${updated.time}`,
  ]
}
