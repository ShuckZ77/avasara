// One booking as a row of the host's "Avasara bookings" sheet (times in the host's own time zone).
import { SHEET_HEADER } from './google.ts'

export interface SheetBooking {
  id: string; status: string; start: string; end: string; timeZone: string; meeting: string
  guestName: string; guestEmail: string; guestPhone: string | null; notes: string | null; meetUrl: string | null; createdAt: string
}

export function sheetRow(b: SheetBooking): string[] {
  const at = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: b.timeZone, ...o }).format(new Date(iso))
  const row = [
    b.id, b.status === 'failed' ? 'cancelled' : b.status,
    at(b.start, { year: 'numeric', month: '2-digit', day: '2-digit' }).split('/').reverse().join('-'),
    at(b.start, { hour: '2-digit', minute: '2-digit', hour12: false }), at(b.end, { hour: '2-digit', minute: '2-digit', hour12: false }),
    b.timeZone, b.meeting, b.guestName, b.guestEmail, b.guestPhone ?? '', b.notes ?? '', b.meetUrl ?? '',
    at(b.createdAt, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }),
  ]
  // Cells that start with = + - @ would run as formulas in the host's sheet: we write RAW, and prefix with ' to be safe.
  return row.slice(0, SHEET_HEADER.length).map((v) => (/^[=+\-@]/.test(v) ? `'${v}` : v))
}
