// "Still coming?": a link in the host's reminder where the guest says yes or "I can't come" (pages/Coming.tsx).
// The link holds booking id + token. The token is worked out from the server's key, never stored, and opens nothing else.
// Opening the page only reads: an answer is saved by a button press, never by an address (chat apps and mail scanners open links).
import { changeBooking, fail, sameHex, type BookingRecord, type Calendars, type Clock, type Db, type Sheets } from './booking-api.ts'
import { AvasaraError } from './core/model.ts'
import { saidYes } from './core/rows.ts'
import type { Guard } from './guard.ts'

export interface ComingDeps {
  db: Db; clock: Clock; calendars: Calendars; sheets: Sheets; guard: Guard
  log: (line: Record<string, unknown>) => void
  token(bookingId: string): Promise<string>
}

/** Hosts send this link in chats, so: no phone, email, answers, address, join link or private token. */
export interface ComingView {
  hostName: string; hostHandle: string; hostTimeZone: string; eventTitle: string; eventSlug: string; durationMin: number; meeting: string
  start: string; end: string; status: 'confirmed' | 'cancelled'; saidYes: boolean
  /** Said by the server, because a phone's clock can be wrong. */
  started: boolean
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const isId = (v: unknown): v is string => typeof v === 'string' && UUID.test(v)
const over = (b: BookingRecord) => b.status === 'cancelled' || b.status === 'failed'

/** POST manage { action: 'coming-get' | 'coming-yes' | 'coming-no', id, token, start? }. An answer names the `start` the guest
 *  was looking at: if the meeting has moved since, nothing is saved and the new time goes back. */
export async function coming(input: unknown, d: ComingDeps): Promise<ComingView> {
  const b = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const action = /^coming-(get|yes|no)$/.exec(String(b.action))?.[1] ?? fail('AVA-2005')
  const [found] = await Promise.all([isId(b.id) ? d.db.bookingById(b.id) : null, d.guard.visitor('manage')])
  // The same answer for a wrong id and a wrong token. Without the column (before migration 0016) no link was ever made.
  let row = found && 'coming_start' in found && typeof b.token === 'string' && sameHex(b.token, await d.token(found.id)) ? found : fail('AVA-3006')
  const now = d.clock.now()
  const host = (await d.db.hostById(row.host_id, now)) ?? fail('AVA-3006')
  const type = host.eventTypes.find((e) => e.id === row.event_type_id) ?? fail('AVA-3006')

  if (action !== 'get') {
    if (typeof b.start !== 'string' || Number.isNaN(Date.parse(b.start))) fail('AVA-2005')
    if (over(row)) { if (action === 'yes') fail('AVA-3007') } // "can't come" twice: nothing left to do
    else if (new Date(row.start_utc) <= now) fail('AVA-3010')
    else if (Date.parse(b.start as string) === Date.parse(row.start_utc)) {
      if (action === 'yes') {
        if (await d.db.updateBooking(row.id, { coming_start: row.start_utc }, row) === false) return coming(input, d) // cancelled or moved just now: look again
        row = { ...row, coming_start: row.start_utc }
      } else {
        const v = await changeBooking('cancel', row, () => now, d.db, d.clock, d.calendars, d.log, d.sheets, d.guard, { cantCome: true, onlyThen: true })
        row = { ...row, status: v.status, start_utc: v.start, end_utc: v.end }
      }
    }
  }
  return {
    hostName: host.profile.name, hostHandle: host.profile.handle ?? '', hostTimeZone: host.profile.time_zone,
    eventTitle: type.title, eventSlug: type.slug, durationMin: type.duration_min, meeting: type.meeting, start: row.start_utc, end: row.end_utc,
    status: over(row) ? 'cancelled' : 'confirmed', saidYes: !over(row) && saidYes(row), started: new Date(row.start_utc) <= now,
  }
}

export interface ComingLinkDeps {
  userFromJwt(jwt: string): Promise<string | null>
  /** These bookings, only as far as they are this host's. */
  bookingsOf(hostId: string, ids: string[]): Promise<BookingRecord[]>
  token(bookingId: string): Promise<string>
  clock: Clock
}

/** POST host-actions { action: 'coming-links', ids } (1 to 20) -> a link per booking. Bookings that can't have one are left out. */
export async function comingLinks(input: unknown, authHeader: string | null, d: ComingLinkDeps): Promise<{ links: Record<string, string> }> {
  const jwt = /^Bearer (.+)$/.exec(authHeader ?? '')?.[1]
  const hostId = jwt && (await d.userFromJwt(jwt))
  if (!hostId) throw new AvasaraError('AVA-1001', 'Please sign in again.')
  const { ids } = input as { ids?: unknown }
  if (!Array.isArray(ids) || !ids.length || ids.length > 20 || !ids.every(isId)) return fail('AVA-2005')
  const open = (await d.bookingsOf(hostId, ids)).filter((b) => b.status === 'confirmed' && 'coming_start' in b && new Date(b.start_utc) > d.clock.now())
  return { links: Object.fromEntries(await Promise.all(open.map(async (b) => [b.id, `${d.clock.site}/c/${b.id}#${await d.token(b.id)}`]))) }
}
