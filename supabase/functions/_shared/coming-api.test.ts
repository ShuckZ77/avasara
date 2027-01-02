// "Still coming?": the link in the host's reminder, and what the guest's two buttons do.
import { beforeEach, describe, expect, it } from 'vitest'
import type { BookingRecord, Db } from './booking-api.ts'
import { coming, comingLinks, type ComingDeps, type ComingLinkDeps } from './coming-api.ts'
import type { HostData } from './core/scheduling.ts'
import { keyedHash } from './guard.ts'

const H = '11111111-1111-4111-8111-111111111111', OTHER = '22222222-2222-4222-8222-222222222222'
const A = 'aaaaaaaa-0000-4000-8000-000000000001', B = 'bbbbbbbb-0000-4000-8000-000000000002'
const START = '2027-01-06T04:30:00+00:00' // as the database writes it
const token = (id: string) => keyedHash('coming|server-key', id)
const code = (p: Promise<unknown>) => p.then(() => 'no error', (e: { code?: string }) => e.code ?? String(e))

let rows: BookingRecord[], patches: unknown[], told: string[], log: string[], now: string
const row = (id: string, o: Partial<BookingRecord> = {}): BookingRecord => ({
  id, host_id: H, event_type_id: 'e1', guest_name: 'Rahul Verma', guest_email: 'rahul@example.com', guest_phone: '+91 98765 43210', notes: 'private', source: null,
  start_utc: START, end_utc: '2027-01-06T05:00:00+00:00', status: 'confirmed', google_event_id: null, meet_url: 'https://meet.google.com/x', manage_token_hash: 'f'.repeat(64), created_at: '2027-01-01T00:00:00Z',
  change_notice_min: 1440, answers: [{ q: 'Class?', a: '9' }], late_cancel: false, coming_start: null, attended: null, ...o,
})
const host = (): HostData => ({
  profile: { id: H, handle: 'anita', name: 'Anita Rao', headline: null, time_zone: 'Asia/Kolkata', place: 'Pune', role: 'host', created_at: '' },
  eventTypes: [{ id: 'e1', host_id: H, slug: 'intro', title: 'Intro call', description: 'words', meeting: 'In person', duration_min: 30, interval_min: null, buffer_before_min: 0, buffer_after_min: 0, min_notice_min: 0, window_days: 60, daily_cap: null, active: true, created_at: '' }],
  weekly: [], overrides: [], bookings: [],
})
const db: Db = {
  hostByHandle: async () => host(), hostById: async () => host(), bookingById: async (id) => { const r = rows.find((x) => x.id === id); return r ? { ...r } : null },
  insertBooking: async () => {}, updateBooking: async (id, patch, still) => {
    const r = rows.find((x) => x.id === id)!
    if (still && (r.status !== still.status || r.start_utc !== still.start_utc)) return false
    patches.push(patch)
    Object.assign(r, patch)
  },
  meetingDetails: async () => ({ join_link: 'https://zoom.us/j/1', invite_note: null, address: '12 MG Road' }),
}
const deps = (): ComingDeps => ({
  db, clock: { now: () => new Date(now), site: 'https://x.io' }, token, log: () => {},
  calendars: { forHost: async () => null }, sheets: { forHost: async () => null, notify: async (_h, kind, b) => { told.push(b.late ? `${kind} late` : kind) } },
  guard: { visitor: async (kind) => { log.push(kind) }, booking: async () => {}, move: async () => {} },
})
const ask = async (action: string, more: object = {}) => coming({ action: `coming-${action}`, id: A, token: await token(A), start: '2027-01-06T04:30:00.000Z', ...more }, deps())

beforeEach(() => { rows = [row(A), row(B)]; patches = []; told = []; log = []; now = '2027-01-05T10:00:00Z' })

describe('the guest answers', () => {
  it('opening changes nothing, and shows only what the page needs', async () => {
    expect(await ask('get')).toEqual({
      hostName: 'Anita Rao', hostHandle: 'anita', hostTimeZone: 'Asia/Kolkata', eventTitle: 'Intro call', eventSlug: 'intro', durationMin: 30, meeting: 'In person',
      start: START, end: '2027-01-06T05:00:00+00:00', status: 'confirmed', saidYes: false, started: false,
    })
    expect([patches, told]).toEqual([[], []])
    expect(log).toEqual(['manage']) // the same limit as the private link
  })
  it('yes is kept with the start time, and is safe to repeat', async () => {
    expect((await ask('yes')).saidYes).toBe(true)
    expect((await ask('yes')).saidYes).toBe(true)
    expect(rows[0].coming_start).toBe(START)
    expect(rows[0].status).toBe('confirmed')
    expect(rows[1].coming_start).toBeNull()
    expect(told).toEqual([])
  })
  it('after a move an old yes no longer counts', async () => {
    await ask('yes')
    Object.assign(rows[0], { start_utc: '2027-01-07T04:30:00+00:00', end_utc: '2027-01-07T05:00:00+00:00' })
    expect(await ask('get')).toMatchObject({ saidYes: false, start: '2027-01-07T04:30:00+00:00' })
  })
  it('moved while the page was open: no answer is saved for a time the guest has not seen', async () => {
    rows[0].start_utc = '2027-01-07T04:30:00+00:00'
    for (const action of ['yes', 'no']) expect(await ask(action)).toMatchObject({ status: 'confirmed', saidYes: false, start: '2027-01-07T04:30:00+00:00' })
    expect([patches, told]).toEqual([[], []])
    expect(await code(ask('yes', { start: undefined }))).toBe('AVA-2005')
    expect(await code(ask('no', { start: 'soon' }))).toBe('AVA-2005')
  })
  it('"I can\'t come" works after the time limit, tells the host once, and is marked late', async () => {
    expect((await ask('no')).status).toBe('cancelled')
    expect((await ask('no')).status).toBe('cancelled')
    expect(told).toEqual(['cancelled late'])
    expect(patches).toEqual([{ status: 'cancelled', late_cancel: true }])
    expect(await code(ask('yes'))).toBe('AVA-3007')
    now = '2027-01-08T00:00:00Z'
    expect((await ask('no')).status).toBe('cancelled') // also long after
  })
  it('pressed again while the first answer is still on its way: one cancel, the host is told once', async () => {
    const both = await Promise.all([ask('no'), ask('no')])
    expect(both.map((v) => v.status)).toEqual(['cancelled', 'cancelled'])
    expect(told).toEqual(['cancelled late'])
    expect(patches).toHaveLength(1)
  })
  it('the host moves it while the answer is being saved: the new time stays booked, and comes back', async () => {
    const moved = { start_utc: '2027-01-07T04:30:00+00:00', end_utc: '2027-01-07T05:00:00+00:00' }
    const d = deps()
    d.calendars = { forHost: async () => { Object.assign(rows[0], moved); return null } } // connecting to Google takes a moment
    expect(await coming({ action: 'coming-no', id: A, token: await token(A), start: START }, d)).toMatchObject({ status: 'confirmed', saidYes: false, start: moved.start_utc, end: moved.end_utc })
    expect([patches, told]).toEqual([[], []])
  })
  it('cancelled while the yes is being saved: never answered with "you are coming"', async () => {
    const d = deps()
    d.db = { ...db, updateBooking: async (...a) => { rows[0].status = 'cancelled'; return db.updateBooking(...a) } }
    expect(await code(coming({ action: 'coming-yes', id: A, token: await token(A), start: START }, d))).toBe('AVA-3007')
    expect(rows[0].coming_start).toBeNull()
  })
  it('in time it is an ordinary cancel; after a yes too', async () => {
    now = '2027-01-04T10:00:00Z'
    await ask('yes')
    expect(await ask('no')).toMatchObject({ status: 'cancelled', saidYes: false })
    expect(told).toEqual(['cancelled'])
    expect(rows[0].late_cancel).toBe(false)
  })
  it('once the meeting has started: nothing can be answered', async () => {
    now = '2027-01-06T04:30:00Z'
    expect((await ask('get')).started).toBe(true)
    expect(await code(ask('yes'))).toBe('AVA-3010')
    expect(await code(ask('no'))).toBe('AVA-3010')
    expect([patches, told]).toEqual([[], []])
  })
  it('a wrong id, another booking\'s token, or no token: the same answer', async () => {
    const wrong = [{ token: await token(B) }, { token: '0'.repeat(32) }, { token: '' }, { token: undefined }, { id: 'nope' }, { id: 'cccccccc-0000-4000-8000-000000000003' }]
    for (const w of wrong) for (const action of ['get', 'yes', 'no']) expect(await code(ask(action, w))).toBe('AVA-3006')
    expect(patches).toEqual([])
    expect(log).toHaveLength(wrong.length * 3) // wrong tries are counted
    expect(await code(ask('maybe'))).toBe('AVA-2005')
    expect(await code(coming(null, deps()))).toBe('AVA-2005')
  })
  it('before migration 0016 there are no such links', async () => {
    delete rows[0].coming_start
    for (const action of ['get', 'yes', 'no']) expect(await code(ask(action))).toBe('AVA-3006')
    expect(patches).toEqual([])
  })
})

describe('the host asks for links', () => {
  const linkDeps: ComingLinkDeps = {
    userFromJwt: async (jwt) => (jwt === 'good' ? H : null), token, clock: { now: () => new Date(now), site: 'https://x.io' },
    bookingsOf: async (hostId, ids) => rows.filter((r) => r.host_id === hostId && ids.includes(r.id)),
  }
  const links = (ids: unknown, auth: string | null = 'Bearer good') => comingLinks({ action: 'coming-links', ids }, auth, linkDeps)

  it('one link for each, with the token after the #', async () => {
    expect(await links([A, B])).toEqual({ links: { [A]: `https://x.io/c/${A}#${await token(A)}`, [B]: `https://x.io/c/${B}#${await token(B)}` } })
  })
  it('leaves out another host\'s, cancelled and started ones without an error', async () => {
    rows[0].host_id = OTHER
    rows[1].status = 'cancelled'
    expect(await links([A, B, 'cccccccc-0000-4000-8000-000000000003'])).toEqual({ links: {} })
    rows = [row(A, { start_utc: now })]
    expect(await links([A])).toEqual({ links: {} })
  })
  it('before migration 0016: none', async () => {
    rows.forEach((r) => { delete r.coming_start })
    expect(await links([A, B])).toEqual({ links: {} })
  })
  it('needs the host\'s session, and 1 to 20 ids', async () => {
    expect(await code(links([A], null))).toBe('AVA-1001')
    expect(await code(links([A], 'Bearer bad'))).toBe('AVA-1001')
    for (const bad of [undefined, [], ['x'], [1], Array(21).fill(A)]) expect(await code(links(bad))).toBe('AVA-2005')
    expect(Object.keys((await links(Array(20).fill(A))).links)).toEqual([A])
  })
})

it('this token does not open the private link', async () => {
  const { manage } = await import('./booking-api.ts')
  expect(await code(manage({ action: 'get', id: A, token: await token(A) }, db, deps().clock))).toBe('AVA-3006')
})
