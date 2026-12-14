// Host actions that also touch Google: cancelling a booking removes its calendar event, and Google tells the guest.
// Called with the host's own Supabase session token; the booking must belong to that host.
import { AvasaraError } from './core/model.ts'
import type { BookingRecord, Calendars, Sheets } from './booking-api.ts'

export interface HostDeps {
  userFromJwt(jwt: string): Promise<string | null>
  bookingById(id: string): Promise<BookingRecord | null>
  cancelBooking(id: string): Promise<void>
  calendars: Calendars
  sheets?: Sheets
  log: (line: Record<string, unknown>) => void
}

const fail = (code: string, message: string): never => { throw new AvasaraError(code, message) }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** POST host-actions { action: 'cancel', id } */
export async function hostActions(input: unknown, authHeader: string | null, deps: HostDeps): Promise<{ ok: true }> {
  const body = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const jwt = /^Bearer (.+)$/.exec(authHeader ?? '')?.[1]
  const hostId = (jwt && (await deps.userFromJwt(jwt))) || fail('AVA-1001', 'Please sign in again.')
  if (body.action !== 'cancel' || typeof body.id !== 'string' || !UUID.test(body.id)) return fail('AVA-2005', 'Check the details and try again.')
  const b = await deps.bookingById(body.id)
  // Another host's booking looks exactly like a missing one.
  if (!b || b.host_id !== hostId) return fail('AVA-2007', 'That booking was not found.')
  if (b.status === 'cancelled' || b.status === 'failed') return { ok: true }
  await deps.cancelBooking(b.id)
  if (b.google_event_id) {
    try {
      const cal = await deps.calendars.forHost(hostId)
      if (cal) await cal.cancel(b.google_event_id)
    } catch (e) {
      deps.log({ calendar: 'cancel', failed: e instanceof Error ? e.name : 'error' }) // the booking is cancelled either way
    }
  }
  try {
    const sheet = await deps.sheets?.forHost(hostId)
    if (sheet) await sheet.setStatus(b.id, 'cancelled')
  } catch (e) {
    deps.log({ calendar: 'sheet', failed: e instanceof Error ? e.name : 'error' })
  }
  return { ok: true }
}
