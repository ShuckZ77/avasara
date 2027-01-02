// "I'm attending": the meetings a signed-in person booked with OTHERS, found by the email their sign-in has confirmed.
// The email comes from the session on the server, never from the browser, so nobody can ask for someone else's bookings.
// Moving and cancelling go through changeBooking(), the same path as the guest's private link.
import { changeBooking, type BookingRecord, type Calendars, type Clock, type Db, type GuestView, type Sheets } from './booking-api.ts'
import { AvasaraError, IN_PERSON } from './core/model.ts'
import type { Guard } from './guard.ts'

/** A booking with its meeting and host, as read for the list. */
export interface AttendingRow {
  id: string; start_utc: string; end_utc: string; status: string; meet_url: string | null; google_event_id: string | null
  meeting: { slug: string; title: string; description: string | null; duration_min: number; meeting: string; join_link: string | null; address?: string | null }
  host: { name: string; handle: string | null; time_zone: string; place: string | null }
}
export interface AttendingDeps {
  /** The session's email, only when the sign-in provider confirmed it. Null: not signed in. */
  confirmedEmail(jwt: string): Promise<string | null>
  /** Bookings for exactly this email (capital letters don't matter) that start after `since`, earliest first. */
  bookingsFor(email: string, since: Date, limit: number): Promise<AttendingRow[]>
  db: Db
  clock: Clock
  calendars: Calendars
  sheets: Sheets
  guard: Guard
  log(line: Record<string, unknown>): void
}

const fail = (code: string, message: string): never => { throw new AvasaraError(code, message) }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const DAYS_BACK = 180
const MOST = 200

const view = (r: AttendingRow): GuestView => ({
  id: r.id, hostName: r.host.name, hostHandle: r.host.handle ?? '', hostTimeZone: r.host.time_zone, hostPlace: r.host.place ?? undefined,
  eventSlug: r.meeting.slug, eventTitle: r.meeting.title, durationMin: r.meeting.duration_min, meeting: r.meeting.meeting,
  start: r.start_utc, end: r.end_utc, status: r.status === 'failed' ? 'cancelled' : (r.status as GuestView['status']),
  meetUrl: r.meet_url ?? undefined, joinUrl: r.status === 'cancelled' ? undefined : r.meeting.join_link ?? undefined,
  address: r.status === 'cancelled' || r.meeting.meeting !== IN_PERSON ? undefined : r.meeting.address ?? undefined,
  description: r.meeting.description ?? undefined, invited: !!r.google_event_id,
})

/** POST host-actions { action: 'attending' } | { action: 'attending-get' | 'attending-cancel', id, cantCome? } | { action: 'attending-move', id, start } */
export async function attending(input: Record<string, unknown>, authHeader: string | null, d: AttendingDeps): Promise<{ bookings: GuestView[] } | GuestView> {
  const jwt = /^Bearer (.+)$/.exec(authHeader ?? '')?.[1]
  const email = (jwt && (await d.confirmedEmail(jwt))) || fail('AVA-1001', 'Please sign in again.')
  if (input.action === 'attending') {
    const since = new Date(d.clock.now().getTime() - DAYS_BACK * 86_400_000)
    return { bookings: (await d.bookingsFor(email, since, MOST)).map(view) }
  }

  const id = typeof input.id === 'string' && UUID.test(input.id) ? input.id : fail('AVA-2007', 'That booking was not found.')
  const b: BookingRecord | null = await d.db.bookingById(id)
  // Someone else's booking looks exactly like a missing one.
  if (!b || b.guest_email.trim().toLowerCase() !== email.trim().toLowerCase()) return fail('AVA-2007', 'That booking was not found.')
  const action = input.action === 'attending-cancel' ? 'cancel' : input.action === 'attending-move' ? 'reschedule' : 'get'
  return changeBooking(action, b, () => {
    const start = typeof input.start === 'string' && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(input.start) ? new Date(input.start) : null
    return start && !Number.isNaN(start.getTime()) ? start : fail('AVA-2005', 'Check the details and try again.')
  }, d.db, d.clock, d.calendars, d.log, d.sheets, d.guard, input.cantCome === true ? { cantCome: true } : {})
}
