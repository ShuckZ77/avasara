// Host actions that also touch Google: cancelling a booking removes its calendar event, and Google tells the guest.
// Called with the host's own Supabase session token; the booking must belong to that host.
import { removeEvent } from './calendar-sync.ts'
import { NOTE_MAX } from './core/limits.ts'
import { AvasaraError } from './core/model.ts'
import { book, changeBooking, type BookingRecord, type Calendars, type Clock, type Db, type GuestView, type Sheets } from './booking-api.ts'
import type { Guard } from './guard.ts'

export interface HostDeps {
  userFromJwt(jwt: string): Promise<string | null>
  bookingById(id: string): Promise<BookingRecord | null>
  cancelBooking(id: string): Promise<void>
  calendars: Calendars
  sheets?: Sheets
  /** Saves the host's private note; empty text removes it. */
  saveNote(hostId: string, bookingId: string, note: string): Promise<void>
  log: (line: Record<string, unknown>) => void
}

const fail = (code: string, message: string): never => { throw new AvasaraError(code, message) }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** POST host-actions { action: 'cancel', id } | { action: 'note', id, note } */
export async function hostActions(input: unknown, authHeader: string | null, deps: HostDeps): Promise<{ ok: true }> {
  const body = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const jwt = /^Bearer (.+)$/.exec(authHeader ?? '')?.[1]
  const hostId = (jwt && (await deps.userFromJwt(jwt))) || fail('AVA-1001', 'Please sign in again.')
  if ((body.action !== 'cancel' && body.action !== 'note') || typeof body.id !== 'string' || !UUID.test(body.id)) return fail('AVA-2005', 'Check the details and try again.')
  const b = await deps.bookingById(body.id)
  // Another host's booking looks exactly like a missing one.
  if (!b || b.host_id !== hostId) return fail('AVA-2007', 'That booking was not found.')
  if (body.action === 'note') {
    const note = typeof body.note === 'string' ? body.note.trim() : null
    if (note === null || note.length > NOTE_MAX) return fail('AVA-2005', `A note can have up to ${NOTE_MAX} characters.`)
    await deps.saveNote(hostId, b.id, note)
    try {
      await (await deps.sheets?.forHost(hostId))?.setNote?.(b.id, note)
    } catch (e) {
      deps.log({ calendar: 'sheet', failed: e instanceof Error ? e.name : 'error' }) // the note is saved either way
    }
    return { ok: true }
  }
  if (b.status === 'cancelled' || b.status === 'failed') return { ok: true }
  await deps.cancelBooking(b.id)
  const tellGoogle = async (now: BookingRecord) => {
    const cal = await deps.calendars.forHost(hostId)
    if (cal) await removeEvent(now, cal)
  }
  try {
    await tellGoogle(b)
  } catch (e) {
    deps.log({ calendar: 'cancel', failed: e instanceof Error ? e.name : 'error' }) // the booking is cancelled either way
    deps.calendars.later?.('cancel', async () => tellGoogle((await deps.bookingById(b.id)) ?? b)) // read again: its event may have been saved meanwhile
  }
  try {
    const sheet = await deps.sheets?.forHost(hostId)
    if (sheet) await sheet.setStatus(b.id, 'cancelled')
  } catch (e) {
    deps.log({ calendar: 'sheet', failed: e instanceof Error ? e.name : 'error' })
  }
  return { ok: true }
}

export interface RemovedDeps extends Pick<HostDeps, 'userFromJwt' | 'calendars' | 'log'> {
  /** The host's next confirmed bookings that are not over and have a Google event, soonest first. */
  upcomingEvents(hostId: string): Promise<{ id: string; google_event_id: string; google_calendar_id?: string | null }[]>
}

/** POST host-actions { action: 'removed-in-google' } -> the upcoming bookings whose event the host deleted in Google Calendar.
 *  Bookings asks about them; nothing is cancelled here. What Google can't answer is left out. */
export async function removedInGoogle(authHeader: string | null, d: RemovedDeps): Promise<{ ids: string[] }> {
  const jwt = /^Bearer (.+)$/.exec(authHeader ?? '')?.[1]
  const hostId = (jwt && (await d.userFromJwt(jwt))) || fail('AVA-1001', 'Please sign in again.')
  const failures: string[] = []
  const failed = (e: unknown) => { failures.push(e instanceof Error ? e.name : 'error'); return null }
  const [list, cal] = await Promise.all([d.upcomingEvents(hostId), d.calendars.forHost(hostId).catch(failed)])
  const gone = await Promise.all(list.map((b) => cal?.deleted?.(b.google_event_id, b.google_calendar_id).catch(failed)))
  if (failures.length) d.log({ calendar: 'removed', failed: failures[0], times: failures.length }) // one line, however many events
  return { ids: list.filter((_, i) => gone[i]).map((b) => b.id) }
}

/** What the host's own open and move need: who is signed in, plus the same parts as the guest's private link. */
export interface HostChangeDeps {
  userFromJwt(jwt: string): Promise<string | null>
  db: Db
  clock: Clock
  calendars: Calendars
  sheets: Sheets
  guard: Guard
  log: (line: Record<string, unknown>) => void
}

/** POST host-actions { action: 'host-book', ...what `book` takes } -> the same receipt ("Book next").
 *  The host books for a guest on their OWN page, so the guest need not sign in with Google. That it is the host comes only
 *  from the session. Free times, questions and the limits per host and email stay; the session replaces the bot check. */
export async function hostBook(input: unknown, authHeader: string | null, d: HostChangeDeps): ReturnType<typeof book> {
  const body = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const jwt = /^Bearer (.+)$/.exec(authHeader ?? '')?.[1]
  const hostId = (jwt && (await d.userFromJwt(jwt))) || fail('AVA-1001', 'Please sign in again.')
  const own = (await d.db.hostById(hostId, d.clock.now()))?.profile.handle
  if (!own || body.handle !== own) return fail('AVA-2001', "This booking link doesn't exist.")
  return book({ ...body, source: 'host' }, d.db, d.clock, d.calendars, d.log, { forHost: (h) => d.sheets.forHost(h) }, { ...d.guard, visitor: async () => {} }, { host: true })
}

/** POST host-actions { action: 'host-get', id } | { action: 'host-move', id, start }
 *  The host opens or moves one of their OWN bookings. Same path as the guest's move (changeBooking): the same free-time
 *  check, Google moves the event and tells the guest, the sheet follows, and the move limit per booking applies. */
export async function hostChange(input: unknown, authHeader: string | null, d: HostChangeDeps): Promise<GuestView> {
  const body = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const jwt = /^Bearer (.+)$/.exec(authHeader ?? '')?.[1]
  const hostId = (jwt && (await d.userFromJwt(jwt))) || fail('AVA-1001', 'Please sign in again.')
  const id = typeof body.id === 'string' && UUID.test(body.id) ? body.id : fail('AVA-2007', 'That booking was not found.')
  const b = await d.db.bookingById(id)
  if (!b || b.host_id !== hostId) return fail('AVA-2007', 'That booking was not found.') // another host's looks missing
  return changeBooking(body.action === 'host-move' ? 'reschedule' : 'get', b, () => {
    const start = typeof body.start === 'string' && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(body.start) ? new Date(body.start) : null
    return start && !Number.isNaN(start.getTime()) ? start : fail('AVA-2005', 'Check the details and try again.')
  }, d.db, d.clock, d.calendars, d.log, { forHost: (h) => d.sheets.forHost(h) }, d.guard) // the host's own change: the sheet follows, no email to themselves
}
