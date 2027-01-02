// What a host's phone shows. Lock screens are public: the guest's name, the meeting and the time, nothing else.
import type { SheetBooking } from './sheet-row.ts'
export type AlertKind = 'new' | 'moved' | 'cancelled'
const TITLE: Record<AlertKind, string> = { new: 'New booking', moved: 'Booking moved', cancelled: 'Booking cancelled' }

export function alertFor(kind: AlertKind, b: Pick<SheetBooking, 'id' | 'start' | 'timeZone' | 'meeting' | 'guestName' | 'late'>): { title: string; body: string; url: string; tag: string } {
  // Put together from parts: runtimes join them differently. "Mon 4 Jan, 11:00 AM"
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: b.timeZone })
    .formatToParts(new Date(b.start)).map((x) => [x.type, x.value]))
  const when = `${p.weekday} ${p.day} ${p.month}, ${p.hour}:${p.minute} ${p.dayPeriod}`
  // tag: a second change to one booking replaces its first alert instead of piling up.
  return { title: b.late ? "Can't come (late cancel)" : TITLE[kind], body: `${b.guestName}, ${b.meeting}, ${kind === 'moved' ? 'now ' : ''}${when}`, url: `/app/bookings?b=${b.id}`, tag: b.id }
}
