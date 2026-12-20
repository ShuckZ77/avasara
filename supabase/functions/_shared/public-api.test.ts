// The public API over real Request/Response objects, against an in-memory database.
import { beforeEach, describe, expect, it } from 'vitest'
import type { BookingRecord, Db } from './booking-api.ts'
import { manage } from './booking-api.ts'
import { AvasaraError } from './core/model.ts'
import { noGuard, type Guard } from './guard.ts'
import { publicApi, type ApiDeps } from './public-api.ts'

const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222'
const NOW = new Date('2027-01-04T02:30:00Z') // Monday 08:00 IST
const FULL = `avk_${'a'.repeat(64)}`, READ = `avk_${'b'.repeat(64)}`
const sha = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, '0')).join('')
const event = (id: string, host_id: string, slug: string, meeting = 'Google Meet', active = true) => ({ id, host_id, slug, title: slug, description: null, meeting, duration_min: 30, interval_min: null, buffer_before_min: 0, buffer_after_min: 0, min_notice_min: 0, window_days: 60, daily_cap: null, active, created_at: '' })

let makeDeps: () => ApiDeps
let rows: BookingRecord[], logs: object[], guard: Guard, call: (method: string, path: string, body?: unknown, key?: string | null) => Promise<{ status: number; body: any; headers: Headers }> // eslint-disable-line @typescript-eslint/no-explicit-any
let calendarCalls: string[]
beforeEach(async () => {
  rows = []; logs = []; guard = noGuard; calendarCalls = []
  const host = (id: string) => ({
    profile: { id, handle: id === A ? 'anita' : 'bina', name: id === A ? 'Anita Rao' : 'Bina', headline: null, time_zone: 'Asia/Kolkata', place: null, role: 'host' as const, created_at: '' },
    eventTypes: [event(`e-${id}`, id, 'intro'), event(`z-${id}`, id, 'zoom', 'Online link'), event(`p-${id}`, id, 'paused', 'Google Meet', false)],
    weekly: [1, 2, 3, 4, 5].map((weekday) => ({ host_id: id, weekday, start_min: 540, end_min: 720 })), overrides: [], bookings: rows.filter((r) => r.host_id === id && r.status === 'confirmed'),
  })
  const db: Db = {
    hostByHandle: async (h) => (h === 'anita' ? host(A) : host(B)), hostById: async (id) => host(id),
    bookingById: async (id) => rows.find((r) => r.id === id) ?? null,
    insertBooking: async (r) => { if (rows.some((x) => x.status === 'confirmed' && x.start_utc === r.start_utc)) throw { code: '23P01' }; rows.push({ ...r, created_at: NOW.toISOString(), google_event_id: null, meet_url: null }) },
    updateBooking: async (id, p) => { Object.assign(rows.find((r) => r.id === id)!, p) },
    meetingDetails: async () => ({ join_link: 'https://zoom.us/j/1', invite_note: null }),
  }
  const keys = new Map([[await sha(FULL), { keyId: 'k1', hostId: A, scope: 'full' as const }], [await sha(READ), { keyId: 'k2', hostId: A, scope: 'read' as const }]])
  const deps = (): ApiDeps => ({
    db, clock: { now: () => NOW, site: 'https://example.org' }, guard, log: (l) => logs.push(l), sheets: { forHost: async () => null },
    calendars: { forHost: async () => ({ busy: async () => [{ start: new Date('2027-01-04T03:30:00Z'), end: new Date('2027-01-04T04:00:00Z') }], create: async () => { calendarCalls.push('create'); return { id: 'g1', meetUrl: 'https://meet.google.com/abc-defg-hij' } }, move: async () => { calendarCalls.push('move') }, cancel: async () => { calendarCalls.push('cancel') } }) },
    keyOwner: async (h) => keys.get(h) ?? null,
    listBookings: async (id, q) => rows.filter((r) => r.host_id === id && new Date(r.start_utc) >= q.from && new Date(r.start_utc) < q.to && (!q.status || r.status === q.status)).slice(0, q.limit),
    joinLinks: async () => new Map([[`z-${A}`, 'https://zoom.us/j/1']]),
  })
  makeDeps = deps
  const api = publicApi(deps, (l) => logs.push(l))
  call = async (method, path, body, key = FULL) => {
    const r = await api(new Request(`https://x.supabase.co/api/v1${path}`, { method, headers: key ? { Authorization: `Bearer ${key}` } : {}, ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }) }))
    return { status: r.status, body: await r.json(), headers: r.headers }
  }
})
const guest = { name: 'Ravi Kumar', email: 'ravi@example.com', phone: '+91 98765 43210' }
const at = '2027-01-04T10:00:00+05:30'

describe('public API', () => {
  it('reads: me, meetings and free times (busy calendar times hidden)', async () => {
    expect((await call('GET', '/me')).body).toEqual({ name: 'Anita Rao', link_name: 'anita', link: 'https://example.org/u/anita', time_zone: 'Asia/Kolkata', access: 'full' })
    expect((await call('GET', '/meetings/')).body.meetings.map((m: { meeting: string; active: boolean }) => [m.meeting, m.active])).toEqual([['intro', true], ['zoom', true], ['paused', false]])
    const r = await call('GET', '/free-times?meeting=intro&from=2027-01-04T00:00:00Z&to=2027-01-05T00:00:00Z')
    expect(r.body.free.slice(0, 2)).toEqual(['2027-01-04T04:00:00.000Z', '2027-01-04T04:30:00.000Z']) // 9:00 is busy in Google
    expect((await call('GET', '/free-times?meeting=paused')).body.error.code).toBe('AVA-2002')
    expect((await call('GET', '/free-times?meeting=intro&to=2028-01-01T00:00:00Z')).body.error.message).toContain('31 days')
    expect((await call('GET', '/free-times?meeting=intro&from=tomorrow')).status).toBe(400)
  })

  it('paused (Google connection broken 48 hours): no free times, and booking is refused with AVA-3009', async () => {
    const paused = publicApi(() => ({ ...makeDeps(), calendars: { forHost: async () => null, brokenSince: async () => new Date(NOW.getTime() - 49 * 3_600_000) } }), () => {})
    const ask = async (method: string, path: string, body?: unknown) => {
      const r = await paused(new Request(`https://x.supabase.co/api/v1${path}`, { method, headers: { Authorization: `Bearer ${FULL}` }, ...(body ? { body: JSON.stringify(body) } : {}) }))
      return { status: r.status, body: await r.json() }
    }
    expect((await ask('GET', '/free-times?meeting=intro')).body).toMatchObject({ free: [], paused: true })
    const refused = await ask('POST', '/bookings', { meeting: 'intro', start: at, guest })
    expect([refused.status, refused.body.error.code]).toEqual([409, 'AVA-3009'])
  })

  it('books, reads, moves and cancels; the guest gets a working private link', async () => {
    const made = await call('POST', '/bookings', { meeting: 'intro', start: at, guest })
    expect(made.status).toBe(201)
    expect(made.body).toMatchObject({ status: 'confirmed', meeting: 'intro', start: '2027-01-04T04:30:00.000Z', join_link: 'https://meet.google.com/abc-defg-hij', guest: { ...guest, notes: null }, source: 'api', guest_invited: true })
    const id = made.body.id
    expect((await call('GET', `/bookings/${id}`, undefined, READ)).body.id).toBe(id)
    expect((await call('GET', '/bookings')).body).toMatchObject({ more: false, bookings: [{ id }] })
    expect((await call('POST', `/bookings/${id}/move`, { start: '2027-01-04T11:00:00+05:30' })).body.start).toBe('2027-01-04T05:30:00.000Z')
    expect((await call('POST', `/bookings/${id}/cancel`)).body.status).toBe('cancelled')
    expect((await call('POST', `/bookings/${id}/cancel`)).status).toBe(200) // twice is fine
    expect((await call('POST', `/bookings/${id}/move`, { start: at })).body.error.code).toBe('AVA-3007')
    expect(calendarCalls).toEqual(['create', 'move', 'cancel'])
    const [, token] = made.body.change_link.split('#')
    expect((await manage({ action: 'get', id, token }, { hostById: async () => null, bookingById: async () => rows[0] } as unknown as Db, { now: () => NOW }).catch((e) => e.code))).toBe('AVA-3006') // token accepted, host missing here
  })

  it('same time twice: refused, so a retried request can never double-book', async () => {
    const ask = { meeting: 'intro', start: at, guest }
    await call('POST', '/bookings', ask)
    const again = await call('POST', '/bookings', ask)
    expect([again.status, again.body.error.code]).toEqual([409, 'AVA-3001'])
    expect(rows).toHaveLength(1)
  })

  it('own meeting link is given to the host', async () => {
    expect((await call('POST', '/bookings', { meeting: 'zoom', start: at, guest })).body.join_link).toBe('https://meet.google.com/abc-defg-hij')
    rows[0].meet_url = null
    expect((await call('GET', `/bookings/${rows[0].id}`)).body.join_link).toBe('https://zoom.us/j/1')
  })

  it('wrong, missing or odd keys: 401 and nothing else; read keys cannot change anything', async () => {
    for (const key of [null, 'avk_short', `avk_${'c'.repeat(64)}`, 'sb_secret_x']) {
      const r = await call('GET', '/bookings', undefined, key)
      expect([r.status, r.body.error.code]).toEqual([401, 'AVA-6001'])
    }
    for (const [p, b] of [['/bookings', { meeting: 'intro', start: at, guest }], [`/bookings/${A}/cancel`, {}]] as const) expect((await call('POST', p, b, READ)).status).toBe(403)
    expect(rows).toHaveLength(0)
  })

  it('another host\'s booking looks missing', async () => {
    rows.push({ id: '33333333-3333-4333-8333-333333333333', host_id: B, event_type_id: `e-${B}`, guest_name: 'Secret', guest_email: 's@x.io', guest_phone: null, notes: null, start_utc: '2027-01-04T05:00:00Z', end_utc: '2027-01-04T05:30:00Z', status: 'confirmed', source: null, manage_token_hash: 'h', google_event_id: null, meet_url: null, created_at: NOW.toISOString() })
    for (const [m, p] of [['GET', ''], ['POST', '/cancel'], ['POST', '/move']]) expect((await call(m, `/bookings/${rows[0].id}${p}`, m === 'POST' ? { start: at } : undefined)).status).toBe(404)
    expect((await call('GET', '/bookings')).body.bookings).toEqual([])
    expect(rows[0].status).toBe('confirmed')
  })

  it('clear errors for wrong addresses, bodies and limits; nothing private in logs or headers', async () => {
    expect((await call('GET', '/nope')).body.error).toMatchObject({ code: 'AVA-6003' })
    expect((await call('DELETE', '/bookings')).status).toBe(404)
    expect((await call('GET', '/bookings/1/2/3/4')).status).toBe(404)
    expect((await call('POST', '/bookings', 'not json')).body.error.message).toContain('valid JSON')
    expect((await call('POST', '/bookings', { meeting: 'intro', start: at })).body.error.message).toContain('"guest"')
    expect((await call('POST', '/bookings', { meeting: 'intro', start: at, guest: { name: 'R', email: 'nope' } })).status).toBe(400)
    guard = { ...noGuard, api: async () => { throw new AvasaraError('AVA-3004', 'slow down') } }
    const slow = await call('GET', '/me')
    expect([slow.status, slow.headers.get('Retry-After')]).toEqual([429, '60'])
    expect(slow.headers.get('Access-Control-Allow-Origin')).toBeNull() // a key in a web page doesn't work
    guard = noGuard
    await call('POST', '/bookings', { meeting: 'intro', start: at, guest })
    expect(JSON.stringify(logs)).not.toMatch(/avk_|ravi|98765/i)
  })

  it('the limit per guest email still applies through the API', async () => {
    guard = { ...noGuard, visitor: async () => { throw new Error('bot check must not run') }, booking: async () => { throw new AvasaraError('AVA-3004', 'x') } }
    expect((await call('POST', '/bookings', { meeting: 'intro', start: at, guest })).status).toBe(429)
    expect(rows).toHaveLength(0)
  })
})
