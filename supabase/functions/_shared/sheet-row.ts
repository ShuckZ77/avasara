// One booking as a row of the host's "Avasara bookings" sheet. Final layout (owner, 14 Dec 2026), Booking ID first:
// A booking_id | B date | C start_time | D end_time | E duration_min | F meeting | G guest_name | H guest_email |
// I guest_phone | J status | K notes | L meet_link | M source | N booked_at | O last_updated
// P host_notes was added on 15 Dec 2026, at the end, so nothing moved. A host who already uses column P keeps it.
// Q answers (the host's own questions) was added on 2 Jan 2027 the same way: written once with the row, and by a full sync.
// Written with valueInputOption USER_ENTERED so dates, times and numbers are real values (sortable, filterable);
// every free-text cell gets a leading apostrophe, which forces plain text: guest input can never run as a formula.
// Column names are SQL-style (owner, 14 Dec): easy to import into databases and tools.
import { answersText, type Answer } from './core/questions.ts'

export const SHEET_HEADER = ['booking_id', 'date', 'start_time', 'end_time', 'duration_min', 'meeting', 'guest_name', 'guest_email', 'guest_phone', 'status', 'notes', 'meet_link', 'source', 'booked_at', 'last_updated', 'host_notes', 'answers']
/** Columns Avasara rewrites on every change (A-O). The host's note (P) is written only when the note changes. */
export const FIXED_COLS = 15
export const NOTE_COL = 'P'
export const ANSWERS_COL = 'Q'
export const STATUS_COL = 'J'
export const UPDATED_COL = 'O'

export interface SheetBooking {
  id: string; status: string; start: string; end: string; timeZone: string; meeting: string
  guestName: string; guestEmail: string; guestPhone: string | null; notes: string | null; meetUrl: string | null
  source: string | null; createdAt: string; updatedAt: string
  /** The host's private note; only for a full sync. */
  hostNote?: string
  /** For the alert: the guest said "I can't come" after the time limit. */
  late?: true
  answers?: Answer[] | null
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
  const answers = asText(answersText(b.answers))
  return [
    asText(b.id), s.date, s.time, e.time, String(minutes), asText(b.meeting), asText(b.guestName), asText(b.guestEmail),
    asText(b.guestPhone), statusLabel(b.status), asText(b.notes), asText(b.meetUrl), asText(b.source),
    `${booked.date} ${booked.time}`, `${updated.date} ${updated.time}`,
    ...(b.hostNote === undefined && !answers ? [] : [asText(b.hostNote)]), ...(answers ? [answers] : []),
  ]
}
