// The public API: a host's own programs (CRM, website server, scripts) read free times and make, move or cancel bookings.
// Docs: /developers and /openapi.json. Keys belong on servers, so no CORS headers are sent: a key pasted into a web
// page doesn't work there, on purpose. Bookings go through the same code as the booking page (booking-api.ts).
import { book, changeBooking, isPaused, type BookingRecord, type Calendars, type Clock, type Db, type Sheets } from './booking-api.ts'
import { AvasaraError, usesOwnLink } from './core/model.ts'
import type { EventTypeRow } from './core/rows.ts'
import { freeStarts, schedulingContext } from './core/scheduling.ts'
import type { Guard } from './guard.ts'
import { STATUS } from './http.ts'

export interface BookingQuery { from: Date; to: Date; status?: 'confirmed' | 'cancelled'; limit: number }
export interface ApiDeps {
  db: Db
  clock: Clock
  calendars: Calendars
  sheets: Sheets
  guard: Guard
  log(line: Record<string, unknown>): void
  keyOwner(hash: string): Promise<{ keyId: string; hostId: string; scope: 'read' | 'full' } | null>
  listBookings(hostId: string, q: BookingQuery): Promise<BookingRecord[]>
  joinLinks(hostId: string): Promise<Map<string, string>>
}

/** Every address the API answers. The OpenAPI file is tested against this list. */
export const ROUTES = ['GET /me', 'GET /meetings', 'GET /free-times', 'GET /bookings', 'POST /bookings', 'GET /bookings/{id}', 'POST /bookings/{id}/cancel', 'POST /bookings/{id}/move'] as const

const DAY = 86_400_000
const MAX_BODY = 8 * 1024
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const fail = (code: string, message: string): never => { throw new AvasaraError(code, message) }
const bad = (message: string) => fail('AVA-2005', message)

async function sha256(text: string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))), (b) => b.toString(16).padStart(2, '0')).join('')
}
function when(v: unknown, name: string, fallback?: Date): Date {
  if ((v === null || v === undefined || v === '') && fallback) return fallback
  if (typeof v !== 'string' || v.length > 40 || !/^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:\d{2})$/.test(v) || Number.isNaN(Date.parse(v))) {
    return bad(`"${name}" must be a time like 2027-01-04T10:00:00+05:30.`)
  }
  return new Date(v)
}

const meetingView = (e: EventTypeRow) => ({ meeting: e.slug, title: e.title, description: e.description, minutes: e.duration_min, place: e.meeting, active: e.active })

async function handle(req: Request, d: ApiDeps): Promise<{ status: number; body: unknown }> {
  const key = /^Bearer (avk_[0-9a-f]{64})$/.exec(req.headers.get('Authorization') ?? '')?.[1]
  const owner = key ? await d.keyOwner(await sha256(key)) : null
  if (!owner) {
    await d.guard.badKey?.()
    return fail('AVA-6001', 'Missing or wrong API key. Send it as "Authorization: Bearer avk_...".')
  }
  await d.guard.api?.(owner.keyId)

  const url = new URL(req.url)
  const path = /\/v1(\/.*?)\/?$/.exec(url.pathname)?.[1] ?? '/'
  const [, area, id, action, ...more] = path.split('/')
  const post = req.method === 'POST'
  const route = more.length ? '' : `${req.method} /${area}${id ? '/{id}' : ''}${action ? `/${action}` : ''}`
  if (!(ROUTES as readonly string[]).includes(route)) return fail('AVA-6003', `There is nothing at ${req.method} /v1${path.slice(0, 80)}. See the list at /developers.`)
  if (post && owner.scope !== 'full') return fail('AVA-6002', 'This key can only read. Make a key with full access to book, move or cancel.')
  if (id && !UUID.test(id)) return fail('AVA-2007', 'That booking was not found.')

  let input: Record<string, unknown> = {}
  if (post) {
    const text = await req.text()
    if (text.length > MAX_BODY) return bad('Request too large.')
    try { input = text ? JSON.parse(text) : {} } catch { return bad('The body must be valid JSON.') }
    if (!input || typeof input !== 'object' || Array.isArray(input)) return bad('The body must be a JSON object.')
  }

  const now = d.clock.now()
  const host = (await d.db.hostById(owner.hostId, new Date(now.getTime() - DAY))) ?? fail('AVA-6001', 'This account no longer exists.')
  const q = url.searchParams
  const bySlug = (v: unknown) => host.eventTypes.find((e) => e.slug === v && e.active) ?? fail('AVA-2002', 'No active meeting has that name. GET /v1/meetings lists them ("meeting").')

  const view = async (rows: BookingRecord[]) => {
    const own = rows.some((r) => usesOwnLink(host.eventTypes.find((e) => e.id === r.event_type_id)?.meeting ?? ''))
    const links = own ? await d.joinLinks(owner.hostId).catch(() => new Map<string, string>()) : new Map<string, string>()
    return rows.map((r) => {
      const e = host.eventTypes.find((x) => x.id === r.event_type_id)
      return {
        id: r.id, status: r.status === 'failed' ? 'cancelled' : r.status, meeting: e?.slug ?? null, title: e?.title ?? null, start: new Date(r.start_utc).toISOString(), end: new Date(r.end_utc).toISOString(),
        place: e?.meeting ?? null, join_link: r.meet_url ?? (e && usesOwnLink(e.meeting) ? links.get(e.id) ?? null : null),
        guest: { name: r.guest_name, email: r.guest_email, phone: r.guest_phone, notes: r.notes, answers: (r.answers ?? []).map(({ q, a }) => ({ question: q, answer: a })) }, source: r.source, created_at: new Date(r.created_at).toISOString(),
      }
    })
  }
  const mine = async () => {
    const b = await d.db.bookingById(id)
    return b && b.host_id === owner.hostId ? b : fail('AVA-2007', 'That booking was not found.') // another host's looks missing
  }
  const one = async () => ({ status: 200, body: (await view([await mine()]))[0] })

  switch (route as typeof ROUTES[number]) {
    case 'GET /me':
      return { status: 200, body: { name: host.profile.name, link_name: host.profile.handle, link: `${d.clock.site ?? ''}/u/${host.profile.handle}`, time_zone: host.profile.time_zone, access: owner.scope } }
    case 'GET /meetings':
      return { status: 200, body: { meetings: host.eventTypes.map(meetingView) } }
    case 'GET /free-times': {
      const e = bySlug(q.get('meeting'))
      const from = when(q.get('from'), 'from', now)
      const to = when(q.get('to'), 'to', new Date(from.getTime() + 7 * DAY))
      if (to <= from || to.getTime() - from.getTime() > 31 * DAY) return bad('"to" must be after "from", at most 31 days later.')
      // Paused (Google connection broken 48 hours): no times, so a program doesn't offer what would be refused (AVA-3009).
      if (await isPaused(d.calendars, owner.hostId, now, d.log)) return { status: 200, body: { meeting: e.slug, minutes: e.duration_min, time_zone: host.profile.time_zone, free: [], paused: true } }
      const cal = await d.calendars.forHost(owner.hostId).catch(() => null)
      const busy = cal ? await cal.busy(from, to).catch(() => { d.log({ calendar: 'busy', failed: 'api' }); return [] }) : []
      return { status: 200, body: { meeting: e.slug, minutes: e.duration_min, time_zone: host.profile.time_zone, free: freeStarts(schedulingContext(host, e.slug), from, to, now, busy).map((x) => x.toISOString()) } }
    }
    case 'GET /bookings': {
      const from = when(q.get('from'), 'from', now)
      const to = when(q.get('to'), 'to', new Date(from.getTime() + 60 * DAY))
      const status = q.get('status') || undefined
      if (status && status !== 'confirmed' && status !== 'cancelled') return bad('"status" must be confirmed or cancelled.')
      if (to <= from || to.getTime() - from.getTime() > 366 * DAY) return bad('"to" must be after "from", at most 366 days later.')
      const LIMIT = 100
      const rows = await d.listBookings(owner.hostId, { from, to, status: status as BookingQuery['status'], limit: LIMIT + 1 })
      return { status: 200, body: { bookings: await view(rows.slice(0, LIMIT)), more: rows.length > LIMIT } }
    }
    case 'POST /bookings': {
      const e = bySlug(input.meeting)
      when(input.start, 'start')
      const g = (input.guest && typeof input.guest === 'object' ? input.guest : {}) as Record<string, unknown>
      if (typeof g.name !== 'string' || typeof g.email !== 'string') return bad('"guest" needs a name and an email.')
      const r = await book({ handle: host.profile.handle, eventSlug: e.slug, start: input.start, guest: g, source: input.source ?? 'api' },
        // The key replaces the bot check; the limits per guest email and per host still apply.
        d.db, d.clock, d.calendars, d.log, d.sheets, { ...d.guard, visitor: async () => {} }, { api: true })
      const b = (await d.db.bookingById(r.id)) ?? fail('AVA-2007', 'That booking was not found.')
      return { status: 201, body: { ...(await view([b]))[0], guest_invited: r.invited, change_link: `${d.clock.site ?? ''}/b/${r.id}#${r.token}` } }
    }
    case 'GET /bookings/{id}':
      return one()
    case 'POST /bookings/{id}/cancel':
      await changeBooking('cancel', await mine(), () => now, d.db, d.clock, d.calendars, d.log, d.sheets, d.guard)
      return one()
    case 'POST /bookings/{id}/move':
      await changeBooking('reschedule', await mine(), () => when(input.start, 'start'), d.db, d.clock, d.calendars, d.log, d.sheets, d.guard)
      return one()
  }
}

/** HTTP around the API: JSON in and out, one log line per request, never a key or guest detail in the logs. */
export function publicApi(deps: (req: Request) => ApiDeps, log: (line: Record<string, unknown>) => void) {
  return async (req: Request): Promise<Response> => {
    const t0 = Date.now()
    const requestId = crypto.randomUUID()
    const reply = (status: number, body: unknown, code = 'ok') => {
      log({ fn: 'api', requestId, method: req.method, status, code, ms: Date.now() - t0 })
      return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Request-Id': requestId, ...(status === 429 ? { 'Retry-After': '60' } : {}) } })
    }
    try {
      const r = await handle(req, deps(req))
      return reply(r.status, r.body)
    } catch (e) {
      if (e instanceof AvasaraError) return reply(STATUS[e.code] ?? 400, { error: { code: e.code, message: e.message, requestId } }, e.code)
      log({ fn: 'api', requestId, unexpected: e instanceof Error ? e.name : typeof e, dbCode: (e as { code?: string })?.code })
      return reply(500, { error: { code: 'AVA-9001', message: 'Something went wrong. Try again.', requestId } }, 'AVA-9001')
    }
  }
}
