// The guest functions' logic against an in-memory database that behaves like ours (incl. the overlap guard).
import { describe, expect, it } from 'vitest'
import { book, changeBooking, manage, page, slots, slotsOrPage, type BookingRecord, type Calendars, type Db, type HostCalendar } from './booking-api.ts'
import type { EventTypeRow } from './core/rows.ts'
import type { HostData } from './core/scheduling.ts'
import { GoogleNotFound } from './google.ts'
import { noGuard } from './guard.ts'
import { jsonEndpoint } from './http.ts'

const H = '11111111-1111-4111-8111-111111111111'
// Monday 4 Jan 2027, 08:00 IST. Anita: Mon-Fri 09:00-12:00 IST, 30 min intro, 2 h notice.
const NOW = new Date('2027-01-04T02:30:00Z')
const clock = { now: () => NOW }
const event = (o: Partial<EventTypeRow> = {}): EventTypeRow => ({
  id: 'e1', host_id: H, slug: 'intro', title: 'Intro call', description: null, meeting: 'Google Meet', duration_min: 30, interval_min: null,
  buffer_before_min: 0, buffer_after_min: 0, min_notice_min: 120, window_days: 60, daily_cap: null, active: true, created_at: '', ...o,
})

/** What the database itself fills in for a new booking once migration 0016 has been run. */
const AFTER_0016 = { change_notice_min: null, answers: null, guest_verified: false, late_cancel: false, coming_start: null, attended: null }

function memoryDb(intro: Partial<EventTypeRow> = {}) {
  const host: Omit<HostData, 'bookings'> = {
    profile: { id: H, handle: 'anita', name: 'Anita Rao', headline: null, time_zone: 'Asia/Kolkata', place: 'India', role: 'host', created_at: '' },
    eventTypes: [event(intro), event({ id: 'e2', slug: 'paused', active: false })],
    weekly: [1, 2, 3, 4, 5].map((weekday) => ({ host_id: H, weekday, start_min: 540, end_min: 720 })),
    overrides: [],
  }
  const rows: BookingRecord[] = []
  const active = (b: BookingRecord) => b.status === 'pending' || b.status === 'confirmed'
  const overlaps = (a: { start_utc: string; end_utc: string }, b: { start_utc: string; end_utc: string }) => a.start_utc < b.end_utc && b.start_utc < a.end_utc
  const data = (since: Date): HostData => ({ ...host, bookings: rows.filter((b) => active(b) && new Date(b.end_utc) > since) })
  const db: Db = {
    async hostByHandle(handle, since) { return handle === 'anita' ? data(since) : null },
    async hostById(id, since) { return id === H ? data(since) : null },
    async bookingById(id) { const b = rows.find((x) => x.id === id); return b ? { ...b } : null },
    async insertBooking(row) {
      if (rows.some((b) => active(b) && overlaps(b, row))) throw { code: '23P01' } // bookings_no_overlap
      rows.push({ ...(intro.change_notice_min === undefined ? {} : AFTER_0016), ...row, created_at: new Date(NOW.getTime() + rows.length).toISOString() })
    },
    async updateBooking(id, patch, still) {
      const b = rows.find((x) => x.id === id)!
      if (still && (b.status !== still.status || b.start_utc !== still.start_utc)) return false
      const next = { ...b, ...patch }
      if (active(next) && rows.some((o) => o.id !== id && active(o) && overlaps(o, next))) throw { code: '23P01' }
      Object.assign(b, patch)
    },
  }
  return { db, rows }
}

const ist = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })
const week = { handle: 'anita', eventSlug: 'intro', from: '2027-01-03T18:30:00Z', to: '2027-01-10T18:30:00Z' }
const guest = { name: 'Rahul Verma', email: 'rahul@example.com' }
async function code(p: Promise<unknown>) {
  try { await p } catch (e) { return (e as { code?: string }).code ?? String(e) }
  return 'no error'
}

describe('slots', () => {
  it('returns free start times only (ISO), respecting notice and hours', async () => {
    const { db } = memoryDb()
    const r = await slots(week, db, clock)
    expect(r.slots.slice(0, 4).map(ist)).toEqual(['10:00', '10:30', '11:00', '11:30']) // today, after 2 h notice
    expect(Object.keys(r)).toEqual(['slots'])
  })
  it('refuses bad input, unknown links, paused meetings and huge ranges', async () => {
    const { db } = memoryDb()
    expect(await code(slots({ ...week, handle: 'Nope!' }, db, clock))).toBe('AVA-2005')
    expect(await code(slots({ ...week, handle: 'nobody' }, db, clock))).toBe('AVA-2001')
    expect(await code(slots({ ...week, eventSlug: 'paused' }, db, clock))).toBe('AVA-2002')
    expect(await code(slots({ ...week, to: '2027-03-01T00:00:00Z' }, db, clock))).toBe('AVA-2005')
    expect(await code(slots('not an object', db, clock))).toBe('AVA-2005')
  })
})

describe('page (first view in one call)', () => {
  const ask = { action: 'page', handle: 'anita', from: week.from, to: week.to }
  it('public details, active meetings and the same free times as `slots`; nothing private', async () => {
    const { db } = memoryDb()
    await book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest }, db, clock)
    const r = await page(ask, db, clock)
    expect(r.profile).toEqual({ id: H, handle: 'anita', name: 'Anita Rao', headline: null, place: 'India', time_zone: 'Asia/Kolkata' })
    expect(r.eventTypes.map((e) => e.slug)).toEqual(['intro']) // the paused one stays private
    expect(r.free).toEqual({ intro: (await slots(week, db, clock)).slots })
    expect(JSON.stringify(r)).not.toMatch(/rahul|guest|role|weekly/i)
  })
  it('guests get a fixed list of meeting columns: a column added to the table later never reaches them', async () => {
    const { db } = memoryDb({ secret_column: 'private' } as never)
    const r = await page(ask, db, clock)
    expect(Object.keys(r.eventTypes[0]).sort()).toEqual(Object.keys(event()).sort())
  })
  it('hides the host\'s busy times, asks Google once, and still opens when Google fails', async () => {
    const { db } = memoryDb()
    let asked = 0
    const cal = (busy: HostCalendar['busy']): Calendars => ({ forHost: async () => ({ busy } as HostCalendar) })
    const r = await page(ask, db, clock, cal(async () => { asked++; return [{ start: new Date('2027-01-04T04:30:00Z'), end: new Date('2027-01-04T05:00:00Z') }] }))
    expect(asked).toBe(1)
    expect(r.free.intro).not.toContain('2027-01-04T04:30:00.000Z')
    expect((await page(ask, db, clock, cal(async () => { throw new Error('down') }))).free.intro.length).toBeGreaterThan(0)
  })
  it('same checks as slots; the function picks by action', async () => {
    const { db } = memoryDb()
    expect(await code(page({ ...ask, handle: 'nobody' }, db, clock))).toBe('AVA-2001')
    expect(await code(page({ ...ask, to: '2027-03-01T00:00:00Z' }, db, clock))).toBe('AVA-2005')
    expect(await slotsOrPage(ask, db, clock)).toHaveProperty('profile')
    expect(await slotsOrPage(week, db, clock)).toHaveProperty('slots')
    expect(await code(slotsOrPage(null, db, clock))).toBe('AVA-2005')
  })
})

describe('card (the link preview)', () => {
  const ask = { action: 'card', handle: 'anita' }
  it('name, headline and at most two open meetings; never the address, the link or a paused one', async () => {
    const { db } = memoryDb({ meeting: 'In person' })
    db.meetingDetails = async () => ({ join_link: 'https://zoom.us/j/1', invite_note: null, address: '12 MG Road' })
    expect(await slotsOrPage(ask, db, clock)).toEqual({ card: { name: 'Anita Rao', headline: null, meetings: [{ title: 'Intro call', minutes: 30, place: 'In person' }] } })
  })
  it('an unknown or odd name is no card, not an error', async () => {
    const { db } = memoryDb()
    for (const handle of ['nobody', 'No such!', undefined]) expect(await slotsOrPage({ action: 'card', handle }, db, clock)).toEqual({ card: null })
  })
  it('counts on its own limit: all previews come from one address', async () => {
    const kinds: string[] = []
    await slotsOrPage(ask, memoryDb().db, clock, undefined, undefined, { ...noGuard, visitor: async (k) => { kinds.push(k) } })
    expect(kinds).toEqual(['card'])
  })
})

describe('book', () => {
  it('books a free time, stores only the token hash, and the time disappears from slots', async () => {
    const { db, rows } = memoryDb()
    const r = await book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest }, db, clock)
    expect(r.token).toMatch(/^[0-9a-f]{32}$/)
    expect(rows[0].manage_token_hash).toMatch(/^[0-9a-f]{64}$/)
    expect(JSON.stringify(rows)).not.toContain(r.token)
    expect(rows[0]).toMatchObject({ guest_name: 'Rahul Verma', status: 'confirmed', end_utc: '2027-01-04T05:00:00.000Z' })
    expect((await slots(week, db, clock)).slots).not.toContain('2027-01-04T04:30:00.000Z')
  })
  it('the same time twice: the second guest gets AVA-3001', async () => {
    const { db } = memoryDb()
    const req = { handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest }
    await book(req, db, clock)
    expect(await code(book(req, db, clock))).toBe('AVA-3001')
  })
  it('the database guard still wins if two requests pass the check at once (race)', async () => {
    const { db } = memoryDb()
    const racing: Db = { ...db, hostByHandle: async (h, s) => ({ ...(await db.hostByHandle(h, s))!, bookings: [] }) } // stale read
    const req = { handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest }
    await book(req, racing, clock)
    expect(await code(book(req, racing, clock))).toBe('AVA-3001')
  })
  it.each([['most per day', { daily_cap: 1 }, '05:30'], ['a break between meetings', { buffer_after_min: 30, interval_min: 30 }, '05:00']] as const)('two guests at the same moment: %s still holds, and one of them gets the time', async (_what, rule, second) => {
    const { db, rows } = memoryDb(rule)
    const early: Db = { ...db, hostByHandle: async (h, s) => ({ ...(await db.hostByHandle(h, s))!, bookings: [] }) } // both read before either is saved
    const at = (t: string) => code(book({ handle: 'anita', eventSlug: 'intro', start: `2027-01-05T${t}:00Z`, guest: { ...guest, email: `g${t.slice(0, 2)}@example.com` } }, early, clock))
    expect((await Promise.all([at('04:30'), at(second)])).sort()).toEqual(['AVA-3001', 'no error'])
    expect(rows.map((r) => r.status).sort()).toEqual(['confirmed', 'failed'])
  })
  it('a move that no longer fits once it is saved goes back to its old time', async () => {
    const { db, rows } = memoryDb({ daily_cap: 1 })
    const r = await book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-05T04:30:00Z', guest }, db, clock)
    const meanwhile = { forHost: async () => { // someone books Wednesday while we ask Google
      rows.push({ ...rows[0], id: '99999999-9999-4999-8999-999999999999', start_utc: '2027-01-06T04:30:00.000Z', end_utc: '2027-01-06T05:00:00.000Z' })
      return null
    } }
    expect(await code(manage({ action: 'reschedule', id: r.id, token: r.token, start: '2027-01-06T05:30:00Z' }, db, clock, meanwhile))).toBe('AVA-3001')
    expect(rows[0]).toMatchObject({ status: 'confirmed', start_utc: '2027-01-05T04:30:00.000Z', end_utc: '2027-01-05T05:00:00.000Z' })
  })
  it('refuses times that are not slots, too soon, and bad guest details', async () => {
    const { db, rows } = memoryDb()
    const base = { handle: 'anita', eventSlug: 'intro', guest }
    expect(await code(book({ ...base, start: '2027-01-04T04:31:00Z' }, db, clock))).toMatch(/AVA-300[15]/) // not on the grid
    expect(await code(book({ ...base, start: '2027-01-04T03:30:00Z' }, db, clock))).toMatch(/AVA-300[15]/) // inside 2 h notice
    expect(await code(book({ ...base, start: '2027-01-04T04:30:00Z', guest: { name: 'R', email: 'r@x.io' } }, db, clock))).toBe('AVA-2005')
    expect(await code(book({ ...base, start: '2027-01-04T04:30:00Z', guest: { ...guest, email: 'nope' } }, db, clock))).toBe('AVA-2005')
    expect(await code(book({ ...base, start: '2027-01-04T04:30:00Z', guest: { ...guest, phone: '<script>' } }, db, clock))).toBe('AVA-2005')
    expect(await code(book({ ...base, start: '2027-01-04T04:30:00Z', guest: { ...guest, notes: 'x'.repeat(1001) } }, db, clock))).toBe('AVA-2005')
    expect(rows).toHaveLength(0)
  })
})

describe('a link in the guest\'s name', () => {
  // The name becomes the title of an invite sent from the host's account.
  const as = (name: string) => book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest: { ...guest, name } }, memoryDb().db, clock)
  it.each(['Win www.x.com', 'HTTPS://x.co', 'see ftp://x.co'])('%s is refused, with its own words', async (name) => {
    await expect(as(name)).rejects.toMatchObject({ code: 'AVA-2005', message: 'Enter your name without a link.' })
  })
  it.each(["O'Brien", 'Mr. Rao', 'Dr.Asha K.'])('%s is fine', async (name) => {
    expect(await code(as(name))).toBe('no error')
  })
})

describe('"Most per day" counts only its own meeting type', () => {
  const tue = (time: string) => new Date(`2027-01-05T${time}:00+05:30`).toISOString()
  const at = (start: string) => ({ handle: 'anita', eventSlug: 'intro', start, guest })
  async function twoOthers() {
    const m = memoryDb({ daily_cap: 3 })
    for (const [i, time] of ['09:00', '09:30'].entries()) {
      m.rows.push({
        id: `other-${i}`, host_id: H, event_type_id: 'e2', guest_name: 'X', guest_email: 'x@example.com', guest_phone: null, notes: null, start_utc: tue(time),
        end_utc: new Date(Date.parse(tue(time)) + 1_800_000).toISOString(), status: 'confirmed', source: null, manage_token_hash: '', created_at: '', google_event_id: null, meet_url: null,
      })
    }
    return m
  }
  const left = async (db: Db) => (await slots({ handle: 'anita', eventSlug: 'intro', from: tue('00:00'), to: tue('23:00') }, db, clock)).slots.map(ist)
  it('limit 3 and 2 other meetings that day: 3 more fit, the 4th is not shown and not accepted', async () => {
    const { db } = await twoOthers()
    for (const time of ['10:00', '10:30', '11:00']) {
      expect(await left(db)).toContain(time)
      await book(at(tue(time)), db, clock)
    }
    expect(await left(db)).toEqual([])
    expect(await code(book(at(tue('11:30')), db, clock))).toBe('AVA-3005')
  })
  it('moves follow the same rule: into a full day no, within it yes', async () => {
    const { db } = await twoOthers()
    const [first] = [await book(at(tue('10:00')), db, clock), await book(at(tue('10:30')), db, clock), await book(at(tue('11:00')), db, clock)]
    const wed = await book(at('2027-01-06T04:30:00Z'), db, clock)
    const move = (b: { id: string; token: string }) => code(manage({ action: 'reschedule', id: b.id, token: b.token, start: tue('11:30') }, db, clock))
    expect(await move(wed)).toBe('AVA-3005')
    expect(await move(first)).toBe('no error')
  })
})

describe('manage (guest private link)', () => {
  async function booked() {
    const m = memoryDb()
    const r = await book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest }, m.db, clock)
    return { ...m, r }
  }
  it('shows the booking only with the right token; wrong token and unknown id look the same', async () => {
    const { db, r } = await booked()
    expect(await manage({ action: 'get', id: r.id, token: r.token }, db, clock)).toMatchObject({ hostName: 'Anita Rao', eventTitle: 'Intro call', status: 'confirmed', invited: false })
    expect(await code(manage({ action: 'get', id: r.id, token: '0'.repeat(32) }, db, clock))).toBe('AVA-3006')
    expect(await code(manage({ action: 'get', id: crypto.randomUUID(), token: r.token }, db, clock))).toBe('AVA-3006')
    expect(await code(manage({ action: 'get', id: r.id, token: 'short' }, db, clock))).toBe('AVA-2005')
  })
  it('reschedules to a free time (its own slot does not count) and refuses a taken one', async () => {
    const { db, r } = await booked()
    await book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T05:30:00Z', guest: { name: 'Other', email: 'o@x.io' } }, db, clock)
    expect(await code(manage({ action: 'reschedule', id: r.id, token: r.token, start: '2027-01-04T05:30:00Z' }, db, clock))).toBe('AVA-3001')
    const moved = await manage({ action: 'reschedule', id: r.id, token: r.token, start: '2027-01-04T05:00:00Z' }, db, clock)
    expect(moved).toMatchObject({ start: '2027-01-04T05:00:00.000Z', end: '2027-01-04T05:30:00.000Z' })
  })
  it('cancel frees the time; cancelling twice is fine; a cancelled booking cannot be moved', async () => {
    const { db, r } = await booked()
    expect((await manage({ action: 'cancel', id: r.id, token: r.token }, db, clock)).status).toBe('cancelled')
    expect((await manage({ action: 'cancel', id: r.id, token: r.token }, db, clock)).status).toBe('cancelled')
    expect(await code(manage({ action: 'reschedule', id: r.id, token: r.token, start: '2027-01-04T05:00:00Z' }, db, clock))).toBe('AVA-3007')
    expect((await slots(week, db, clock)).slots).toContain('2027-01-04T04:30:00.000Z')
  })
})

describe('HTTP layer', () => {
  const logs: Record<string, unknown>[] = []
  const ep = jsonEndpoint('book', async (b) => book(b, memoryDb().db, clock), (l) => logs.push(l))
  const post = (body: string, origin = 'https://shuckz77.github.io') =>
    ep(new Request('https://x.supabase.co/functions/v1/book', { method: 'POST', body, headers: { Origin: origin, 'Content-Type': 'application/json' } }))

  it('answers the browser preflight and only allows our sites', async () => {
    const pre = await ep(new Request('https://x/functions/v1/book', { method: 'OPTIONS', headers: { Origin: 'http://127.0.0.1:5173' } }))
    expect(pre.status).toBe(204)
    expect(pre.headers.get('Access-Control-Allow-Origin')).toBe('http://127.0.0.1:5173')
    expect((await post('{}', 'https://evil.example')).headers.get('Access-Control-Allow-Origin')).toBe('https://shuckz77.github.io')
    expect((await post('{}', 'https://bookavasara.pages.dev')).headers.get('Access-Control-Allow-Origin')).toBe('https://bookavasara.pages.dev')
    expect((await post('{}', 'https://abc123.bookavasara.pages.dev')).headers.get('Access-Control-Allow-Origin')).toBe('https://abc123.bookavasara.pages.dev')
    // Look-alikes and someone else's project are not ours.
    expect((await post('{}', 'https://bookavasara.pages.dev.evil.com')).headers.get('Access-Control-Allow-Origin')).toBe('https://shuckz77.github.io')
    expect((await post('{}', 'https://avasara.pages.dev')).headers.get('Access-Control-Allow-Origin')).toBe('https://shuckz77.github.io')
  })
  it('maps errors to HTTP status with the AVA code; bad JSON, GET and huge bodies are refused', async () => {
    const taken = await post(JSON.stringify({ handle: 'nobody', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest }))
    expect(taken.status).toBe(404)
    expect((await taken.json()).error.code).toBe('AVA-2001')
    expect((await post('{not json')).status).toBe(400)
    expect((await post('x'.repeat(17_000))).status).toBe(413)
    expect((await ep(new Request('https://x/functions/v1/book'))).status).toBe(405)
  })
  it('logs carry a requestId and never the guest details or token', async () => {
    logs.length = 0
    const ok = await post(JSON.stringify({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest }))
    expect(ok.status).toBe(200)
    const body = await ok.json()
    const text = JSON.stringify(logs)
    expect(logs[0]).toMatchObject({ fn: 'book', status: 200 })
    expect(text).not.toContain('rahul')
    expect(text).not.toContain(body.token)
  })
})

describe('with the host\'s Google Calendar', () => {
  function fakeCalendar(opts: { busy?: { start: string; end: string }[]; down?: boolean } = {}) {
    const calls: string[] = []
    const cal: HostCalendar = {
      busy: async () => { calls.push('busy'); if (opts.down) throw new Error('google down'); return (opts.busy ?? []).map((b) => ({ start: new Date(b.start), end: new Date(b.end) })) },
      create: async (e) => { calls.push(`create ${e.bookingId} ${e.guestEmail}`); if (opts.down) throw new Error('google down'); return { id: 'evt1', meetUrl: 'https://meet.google.com/abc-defg-hij' } },
      move: async (id) => { calls.push(`move ${id}`) },
      cancel: async (id) => { calls.push(`cancel ${id}`) },
    }
    const calendars: Calendars = { forHost: async () => cal }
    return { calendars, calls }
  }
  const logs: Record<string, unknown>[] = []
  const log = (l: Record<string, unknown>) => logs.push(l)

  it('free times hide the host\'s real busy blocks', async () => {
    const { db } = memoryDb()
    const { calendars } = fakeCalendar({ busy: [{ start: '2027-01-04T04:30:00Z', end: '2027-01-04T05:30:00Z' }] }) // 10:00-11:00 IST
    const r = await slots(week, db, clock, calendars)
    expect(r.slots.slice(0, 2).map(ist)).toEqual(['11:00', '11:30'])
  })
  it('booking re-checks Google, creates the event with a Meet link, and saves it', async () => {
    const { db, rows } = memoryDb()
    const { calendars, calls } = fakeCalendar()
    const r = await book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest }, db, clock, calendars)
    expect(r.meetUrl).toBe('https://meet.google.com/abc-defg-hij')
    expect(calls).toEqual(['busy', `create ${r.id} rahul@example.com`])
    expect(rows[0]).toMatchObject({ google_event_id: 'evt1', meet_url: 'https://meet.google.com/abc-defg-hij' })
  })
  it('a phone call needs a number, and gets no Meet link', async () => {
    const { db } = memoryDb({ meeting: 'Phone call' })
    const sent: Parameters<HostCalendar['create']>[0][] = []
    const calendars: Calendars = { forHost: async () => ({ busy: async () => [], create: async (e) => { sent.push(e); return { id: 'evt1', meetUrl: null } }, move: async () => {}, cancel: async () => {} }) }
    const at = { handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z' }
    expect(await code(book({ ...at, guest }, db, clock, calendars))).toBe('AVA-2005')
    const r = await book({ ...at, guest: { ...guest, phone: '+91 98765 43210' } }, db, clock, calendars)
    expect(r).toMatchObject({ meetUrl: null, invited: true }) // Google still emails the invite
    expect(sent).toHaveLength(1)
    expect(sent[0].meet).toBe(false)
    expect(sent[0].description).toContain('Anita Rao will call Rahul Verma on +91 98765 43210.')
  })
  it('a WhatsApp call also needs a number and gets no Meet link; the invite carries the guest\'s working private link', async () => {
    const { db } = memoryDb({ meeting: 'WhatsApp call' })
    const sent: Parameters<HostCalendar['create']>[0][] = []
    const calendars: Calendars = { forHost: async () => ({ busy: async () => [], create: async (e) => { sent.push(e); return { id: 'evt1', meetUrl: null } }, move: async () => {}, cancel: async () => {} }) }
    const at = { handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z' }
    const site = { ...clock, site: 'https://example.org' }
    expect(await code(book({ ...at, guest }, db, site, calendars))).toBe('AVA-2005')
    await book({ ...at, guest: { ...guest, phone: '+91 98765 43210' } }, db, site, calendars)
    expect(sent[0].meet).toBe(false)
    expect(sent[0].description).toContain('Anita Rao will call Rahul Verma on WhatsApp, +91 98765 43210.')
    const [, id, token] = /<a href="https:\/\/example\.org\/b\/([0-9a-f-]+)#([0-9a-f]{32})">Reschedule or cancel<\/a>/.exec(sent[0].description)!
    expect(sent[0].summary).toBe('Intro call: Anita Rao and Rahul Verma')
    expect(sent[0].description).not.toContain("'s phone:") // the host calls: the number is already in the line above
    expect(sent[0].description.endsWith('Booked with Avasara, a free booking link.')).toBe(true)
    expect((await manage({ action: 'cancel', id, token }, db, clock)).status).toBe('cancelled')
  })
  it('invite text: change link first, then the guest\'s notes and phone under their name, then one Avasara line', async () => {
    const { db } = memoryDb()
    const sent: Parameters<HostCalendar['create']>[0][] = []
    const calendars: Calendars = { forHost: async () => ({ busy: async () => [], create: async (e) => { sent.push(e); return { id: 'evt1', meetUrl: null } }, move: async () => {}, cancel: async () => {} }) }
    await book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest: { ...guest, notes: 'About my exam', phone: '+91 98765 43210' } }, db, { ...clock, site: 'https://example.org' }, calendars)
    const d = sent[0].description
    expect(d).toMatch(/^Need to change it\? <a href="https:\/\/example\.org\/b\/[^"]+">Reschedule or cancel<\/a>/)
    expect(d).toContain("Rahul's notes: About my exam<br>Rahul's phone: +91 98765 43210")
    expect(d.indexOf('Reschedule or cancel')).toBeLessThan(d.indexOf("Rahul's notes"))
  })
  it('invite text: what people typed is shown as text, never as HTML', async () => {
    const { db } = memoryDb()
    const sent: Parameters<HostCalendar['create']>[0][] = []
    const calendars: Calendars = { forHost: async () => ({ busy: async () => [], create: async (e) => { sent.push(e); return { id: 'evt1', meetUrl: null } }, move: async () => {}, cancel: async () => {} }) }
    await book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest: { ...guest, notes: '<a href="https://evil.example">win</a> & "more"' } }, db, clock, calendars)
    expect(sent[0].description).toContain("Rahul's notes: &lt;a href=&quot;https://evil.example&quot;&gt;win&lt;/a&gt; &amp; &quot;more&quot;")
    expect(sent[0].description).not.toContain('<a href="https://evil')
  })
  it.each(['Online link', 'Zoom', 'Microsoft Teams'])('own link (%s): in the invite with the host\'s words, on the receipt and private page, never on the public page', async (meeting) => {
    const m = memoryDb({ meeting })
    const db: Db = { ...m.db, meetingDetails: async () => ({ join_link: 'https://zoom.us/j/1', invite_note: 'Hi {guest}, {host} here. Bring {meeting} notes {x}.' }) }
    const sent: Parameters<HostCalendar['create']>[0][] = []
    const calendars: Calendars = { forHost: async () => ({ busy: async () => [], create: async (e) => { sent.push(e); return { id: 'evt1', meetUrl: null } }, move: async () => {}, cancel: async () => {} }) }
    const r = await book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest }, db, clock, calendars)
    expect(r.joinUrl).toBe('https://zoom.us/j/1')
    expect(sent[0]).toMatchObject({ meet: false, location: 'https://zoom.us/j/1' })
    expect(sent[0].description.startsWith('Hi Rahul, Anita here. Bring Intro call notes {x}.<br><br>Join: <a href="https://zoom.us/j/1">https://zoom.us/j/1</a>')).toBe(true)
    expect((await manage({ action: 'get', id: r.id, token: r.token }, db, clock)).joinUrl).toBe('https://zoom.us/j/1')
    const rowsWritten: { meetUrl: string | null }[] = []
    const sheets = { forHost: async () => ({ upsert: async (x: { meetUrl: string | null }) => { rowsWritten.push(x) }, setStatus: async () => {} }) }
    expect((await manage({ action: 'cancel', id: r.id, token: r.token }, db, clock, undefined, undefined, sheets)).joinUrl).toBeUndefined()
    expect(rowsWritten[0].meetUrl).toBe('https://zoom.us/j/1') // the sheet keeps the link
    expect(JSON.stringify(await page({ handle: 'anita', from: week.from, to: week.to }, db, clock))).not.toMatch(/zoom\.us|join/)
    const broken: Db = { ...memoryDb().db, meetingDetails: async () => { throw new Error('no table') } }
    expect((await book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest }, broken, clock)).id).toBeTruthy()
  })
  it('in person: the address is in the invite, on the receipt and the private page, never on the public page or a cancelled booking', async () => {
    const address = '12 MG Road, <b>Pune</b>\nNext to the temple'
    const m = memoryDb({ meeting: 'In person' })
    const db: Db = { ...m.db, meetingDetails: async () => ({ join_link: 'https://zoom.us/old', invite_note: null, address }) }
    const sent: Parameters<HostCalendar['create']>[0][] = []
    const calendars: Calendars = { forHost: async () => ({ busy: async () => [], create: async (e) => { sent.push(e); return { id: 'evt1', meetUrl: null } }, move: async () => {}, cancel: async () => {} }) }
    const r = await book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest }, db, clock, calendars)
    expect(r).toMatchObject({ address, joinUrl: null })
    expect(sent[0]).toMatchObject({ meet: false, location: address })
    expect(sent[0].description).toContain('Where: 12 MG Road, &lt;b&gt;Pune&lt;/b&gt;<br>Next to the temple')
    expect((await manage({ action: 'get', id: r.id, token: r.token }, db, clock)).address).toBe(address)
    const pub = await page({ handle: 'anita', from: week.from, to: week.to }, db, clock)
    expect(JSON.stringify(pub)).not.toMatch(/MG Road|zoom/)
    expect(pub.eventTypes[0].has_address).toBe(true) // only that there is one
    expect((await manage({ action: 'cancel', id: r.id, token: r.token }, db, clock)).address).toBeUndefined()
  })
  it('in person without an address (before 0015, or none yet), or with a place changed since: no address anywhere', async () => {
    for (const [meeting, details] of [['In person', { join_link: null, invite_note: null }], ['In person', null], ['Google Meet', { join_link: null, invite_note: null, address: '12 MG Road' }]] as const) {
      const db: Db = { ...memoryDb({ meeting }).db, meetingDetails: async () => details }
      const r = await book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest }, db, clock)
      expect(r).not.toHaveProperty('address')
      expect((await manage({ action: 'get', id: r.id, token: r.token }, db, clock)).address).toBeUndefined()
      expect((await page({ handle: 'anita', from: week.from, to: week.to }, db, clock)).eventTypes[0]).not.toHaveProperty('has_address')
    }
  })
  it('a time that became busy in Google is refused', async () => {
    const { db } = memoryDb()
    const { calendars } = fakeCalendar({ busy: [{ start: '2027-01-04T04:30:00Z', end: '2027-01-04T05:00:00Z' }] })
    expect(await code(book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest }, db, clock, calendars))).toMatch(/AVA-300[15]/)
  })
  it('Google down never blocks: times still show, booking still succeeds (no event), and it is logged', async () => {
    const { db, rows } = memoryDb()
    const { calendars } = fakeCalendar({ down: true })
    logs.length = 0
    expect((await slots(week, db, clock, calendars, log)).slots.length).toBeGreaterThan(0)
    const r = await book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest }, db, clock, calendars, log)
    expect(r).toMatchObject({ meetUrl: null, invited: false })
    expect(rows).toHaveLength(1)
    expect(logs.map((l) => l.calendar)).toEqual(['busy', 'busy', 'create'])
    expect(JSON.stringify(logs)).not.toContain('rahul')
  })
  it('reschedule moves the Google event (its own busy block does not count); cancel removes it', async () => {
    const { db } = memoryDb()
    const { calendars, calls } = fakeCalendar({ busy: [{ start: '2027-01-04T04:30:00Z', end: '2027-01-04T05:00:00Z' }] }) // its own event
    const { calendars: atBooking } = fakeCalendar()
    const r = await book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest }, db, clock, atBooking)
    const moved = await manage({ action: 'reschedule', id: r.id, token: r.token, start: '2027-01-04T04:30:00Z' }, db, clock, calendars).catch((e) => e)
    expect(moved.code ?? 'ok').toBe('ok') // same slot again is allowed: its own block is ignored
    await manage({ action: 'reschedule', id: r.id, token: r.token, start: '2027-01-04T05:30:00Z' }, db, clock, calendars)
    await manage({ action: 'cancel', id: r.id, token: r.token }, db, clock, calendars)
    expect(calls.filter((c) => !c.startsWith('busy'))).toEqual(['move evt1', 'move evt1', 'cancel evt1'])
    expect((await manage({ action: 'get', id: r.id, token: r.token }, db, clock)).meetUrl).toBe('https://meet.google.com/abc-defg-hij')
  })
})

describe('when Google fails for a moment', () => {
  const at = { handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest }
  const MEET = 'https://meet.google.com/abc-defg-hij'
  /** A Google that can be switched off, remembers its events, and a background queue the test runs by hand. */
  function google() {
    const g = { down: true, connectDown: false, gone: false, events: new Map<string, string>(), sent: [] as Parameters<HostCalendar['create']>[0][], background: [] as (() => Promise<void>)[] }
    const up = () => { if (g.down) throw new Error('google down') }
    const cal: HostCalendar = {
      busy: async () => [],
      create: async (e) => { up(); g.sent.push(e); const id = g.gone ? 'evt2' : 'evt1'; g.events.set(id, e.start.toISOString()); return { id, meetUrl: MEET, calendarId: 'cal' } },
      move: async (id, start) => { up(); if (g.gone) throw new GoogleNotFound('event'); g.events.set(id, start.toISOString()) },
      cancel: async (id) => { up(); g.events.delete(id) },
    }
    const calendars: Calendars = { forHost: async () => { if (g.connectDown) throw new Error('timeout'); return cal }, later: (_what, work) => { g.background.push(work) } }
    return Object.assign(g, { calendars, cal })
  }
  const site = { ...clock, site: 'https://example.org' }

  it('a booking reaches the calendar in the background, with the guest\'s private link', async () => {
    const { db, rows } = memoryDb(), g = google()
    const r = await book(at, db, site, g.calendars)
    expect(r).toMatchObject({ invited: false, inviteLater: true, meetUrl: null })
    await expect(g.background[0]()).rejects.toThrow('google down') // the runner tries again
    g.down = false
    await g.background[0]()
    expect(rows[0]).toMatchObject({ google_event_id: 'evt1', meet_url: MEET, google_calendar_id: 'cal' })
    expect(g.sent[0]).toMatchObject({ bookingId: r.id })
    expect(g.sent[0].description).toContain(`https://example.org/b/${r.id}#${r.token}`)
  })
  it('also when the connection itself timed out; but never for a host without Google', async () => {
    const { db, rows } = memoryDb(), g = google()
    g.down = false; g.connectDown = true
    await book(at, db, site, g.calendars)
    g.connectDown = false
    await g.background[0]()
    expect(rows[0].google_event_id).toBe('evt1')
    const later: unknown[] = []
    expect(await book(at, memoryDb().db, site, { forHost: async () => null, later: (w) => { later.push(w) } })).not.toHaveProperty('inviteLater')
    expect(later).toEqual([])
  })
  it('moved before the retry: one event, at the new time; cancelled before the retry: no event', async () => {
    const { db } = memoryDb(), g = google()
    const r = await book(at, db, site, g.calendars)
    await manage({ action: 'reschedule', id: r.id, token: r.token, start: '2027-01-04T05:30:00Z' }, db, site, g.calendars)
    g.down = false
    await g.background[0]()
    expect([...g.events.values()]).toEqual(['2027-01-04T05:30:00.000Z'])

    const m = memoryDb(), h = google()
    const s = await book(at, m.db, site, h.calendars)
    await manage({ action: 'cancel', id: s.id, token: s.token }, m.db, site, h.calendars)
    h.down = false
    for (const work of h.background) await work()
    expect(h.sent).toEqual([])
  })
  it('cancelled while the retry is talking to Google: the new event is removed again', async () => {
    const { db, rows } = memoryDb(), g = google()
    await book(at, db, site, g.calendars)
    g.down = false
    const create = g.cal.create
    g.cal.create = async (e) => { const made = await create(e); rows[0].status = 'cancelled'; return made }
    await g.background[0]()
    expect(g.events.size).toBe(0)
  })
  it('a cancel that failed is tried again', async () => {
    const { db } = memoryDb(), g = google()
    g.down = false
    const r = await book(at, db, site, g.calendars)
    g.down = true
    await manage({ action: 'cancel', id: r.id, token: r.token }, db, site, g.calendars)
    expect(g.events.size).toBe(1)
    g.down = false
    await g.background[0]()
    expect(g.events.size).toBe(0)
  })
  it('a move says whether Google took THIS change, not that an event once existed', async () => {
    const { db } = memoryDb(), g = google()
    g.down = false
    const r = await book(at, db, site, g.calendars)
    const move = (start: string, c: Calendars | undefined = g.calendars) => manage({ action: 'reschedule', id: r.id, token: r.token, start }, db, site, c)
    expect((await move('2027-01-04T05:00:00Z')).invited).toBe(true)
    g.down = true
    expect((await move('2027-01-04T05:30:00Z')).invited).toBe(false)
    expect((await move('2027-01-04T06:00:00Z', { forHost: async () => null })).invited).toBe(false) // disconnected since
    g.down = false
    await g.background[0]()
    expect(g.events.get('evt1')).toBe('2027-01-04T06:00:00.000Z') // the newest time, not the one that failed
  })
  it('the host deleted the event in Google: a move makes a new one and saves it', async () => {
    const { db, rows } = memoryDb(), g = google()
    g.down = false
    const r = await book(at, db, site, g.calendars)
    g.gone = true
    const moved = await manage({ action: 'reschedule', id: r.id, token: r.token, start: '2027-01-04T05:30:00Z' }, db, site, g.calendars)
    expect(moved).toMatchObject({ invited: true, meetUrl: MEET })
    expect(rows[0].google_event_id).toBe('evt2')
    expect(g.sent[1]).toMatchObject({ summary: 'Intro call: Anita Rao and Rahul Verma', start: new Date('2027-01-04T05:30:00Z') })
    expect(g.sent[1].description).toContain(`/b/${r.id}#${r.token}`)
  })
})

describe('a meeting that has started', () => {
  const at = { handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest }
  const after = { now: () => new Date('2027-01-05T02:30:00Z') }
  it('the guest can still open it, but not move or cancel it', async () => {
    const { db, rows } = memoryDb()
    const r = await book(at, db, clock)
    const ask = (action: string, c = after) => manage({ action, id: r.id, token: r.token, start: '2027-01-05T05:00:00Z' }, db, c)
    for (const c of [after, { now: () => new Date(at.start) }]) {
      expect(await code(ask('reschedule', c))).toBe('AVA-3010')
      expect(await code(ask('cancel', c))).toBe('AVA-3010')
    }
    expect((await ask('get')).status).toBe('confirmed')
    expect(rows[0].start_utc).toBe('2027-01-04T04:30:00.000Z')
  })
  it('cancelled while a move is being saved: it stays cancelled, and the guest is told so', async () => {
    const { db, rows } = memoryDb()
    const r = await book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-05T04:30:00Z', guest }, db, clock)
    const before = rows[0].start_utc
    const slow = { forHost: async () => { rows[0].status = 'cancelled'; return null } } // connecting to Google takes a moment
    expect(await code(manage({ action: 'reschedule', id: r.id, token: r.token, start: '2027-01-05T05:30:00Z' }, db, clock, slow))).toBe('AVA-3007')
    expect(rows[0]).toMatchObject({ status: 'cancelled', start_utc: before })
  })
  it('the host still can: they may need to put a past booking right', async () => {
    const { hostChange } = await import('./host-api.ts')
    const { db } = memoryDb()
    const r = await book(at, db, clock)
    const d = { userFromJwt: async () => H, db, clock: after, calendars: { forHost: async () => null }, sheets: { forHost: async () => null }, guard: noGuard, log: () => {} }
    expect(await hostChange({ action: 'host-move', id: r.id, start: '2027-01-05T05:00:00Z' }, 'Bearer good', d)).toMatchObject({ start: '2027-01-05T05:00:00.000Z' })
  })
})

/** Every change sent to the database, to check that no column is named before it exists. */
function watch(db: Db) {
  const patches: object[] = []
  return { patches, db: { ...db, updateBooking: async (id: string, p: Parameters<Db['updateBooking']>[1]) => { patches.push(p); return db.updateBooking(id, p) } } }
}
const at = (iso: string) => ({ now: () => new Date(iso) })

describe('until when a guest may move or cancel', () => {
  // Booked Monday 08:00 IST for Wednesday 10:00 IST, guests may change until 24 hours before.
  const START = '2027-01-06T04:30:00.000Z', LIMIT = '2027-01-05T04:30:00.000Z'
  const booked = async (notice: number | undefined, start = START) => {
    const m = memoryDb(notice === undefined ? {} : { change_notice_min: notice })
    const w = watch(m.db)
    const r = await book({ handle: 'anita', eventSlug: 'intro', start, guest }, w.db, clock)
    return { ...m, ...w, r, ask: (action: string, now: string, more: object = {}) => manage({ action, id: r.id, token: r.token, ...more }, w.db, at(now)) }
  }
  const NEW = { start: '2027-01-07T04:30:00Z' }

  it('the rule is stored with the booking, and the guest is told the last moment', async () => {
    const { r, rows, ask } = await booked(1440)
    expect(rows[0].change_notice_min).toBe(1440)
    expect(r.changeUntil).toBe(LIMIT)
    expect((await ask('get', NOW.toISOString())).changeUntil).toBe(LIMIT)
    expect((await booked(0)).r.changeUntil).toBeUndefined() // "until the meeting starts"
  })
  it('a later change of the meeting type does not change a booking already made', async () => {
    const { db, ask } = await booked(60)
    const later: Db = { ...db, hostById: async (id, since) => { const h = await db.hostById(id, since); h!.eventTypes[0].change_notice_min = 2880; return h } }
    expect((await ask('get', NOW.toISOString())).changeUntil).toBe('2027-01-06T03:30:00.000Z')
    const row = (await later.bookingById((await ask('get', NOW.toISOString())).id))!
    expect((await changeBooking('get', row, () => NOW, later, clock, { forHost: async () => null }, () => {}, { forHost: async () => null }, noGuard, {})).changeUntil).toBe('2027-01-06T03:30:00.000Z')
  })
  it('exactly at the limit is fine, one second later is AVA-3011, also for "I\'m attending"', async () => {
    const { ask, r, db } = await booked(1440)
    expect(await code(ask('reschedule', '2027-01-05T04:30:01Z', NEW))).toBe('AVA-3011')
    expect(await code(ask('cancel', '2027-01-05T04:30:01Z'))).toBe('AVA-3011')
    const row = (await db.bookingById(r.id))!
    expect(await code(changeBooking('cancel', row, () => NOW, db, at('2027-01-05T04:30:01Z'), { forHost: async () => null }, () => {}, { forHost: async () => null }, noGuard, {}))).toBe('AVA-3011')
    expect((await ask('get', '2027-01-05T04:30:01Z')).changeUntil).toBe(LIMIT) // looking always works, and says when it closed
    expect((await ask('reschedule', LIMIT, NEW)).start).toBe('2027-01-07T04:30:00.000Z')
  })
  it('too late to change, but "I can\'t come" frees the time, tells the host and is marked', async () => {
    const { r, rows, db, patches } = await booked(1440)
    const told: string[] = []
    const say = (now: string) => manage({ action: 'cancel', id: r.id, token: r.token, cantCome: true }, db, at(now), undefined, undefined, { forHost: async () => null, notify: async (_h, kind) => { told.push(kind) } })
    expect((await say('2027-01-06T04:00:00Z')).status).toBe('cancelled')
    expect(rows[0]).toMatchObject({ status: 'cancelled', late_cancel: true })
    await say('2027-01-06T04:10:00Z') // repeating is safe
    expect(told).toEqual(['cancelled'])
    expect(patches).toHaveLength(1)
  })
  it('"I can\'t come" never moves a booking, never works after the start, and is an ordinary cancel in time', async () => {
    const late = await booked(1440)
    expect(await code(late.ask('reschedule', '2027-01-05T05:00:00Z', { ...NEW, cantCome: true }))).toBe('AVA-3011')
    expect(await code(late.ask('cancel', START, { cantCome: true }))).toBe('AVA-3010')
    await late.ask('cancel', NOW.toISOString(), { cantCome: true })
    expect(late.rows[0].late_cancel).toBe(false)
  })
  it('booked inside the cut-off: 15 minutes to fix a mistake', async () => {
    const { r, ask } = await booked(1440, '2027-01-04T05:30:00Z')
    expect(r.changeUntil).toBe('2027-01-04T02:45:00.000Z')
    expect(await code(ask('cancel', '2027-01-04T02:46:00Z'))).toBe('AVA-3011')
    expect((await ask('cancel', '2027-01-04T02:45:00Z')).status).toBe('cancelled')
  })
  it('a guest\'s own move counts from the new start; a host\'s move lifts the limit; both clear "came" and "said yes"', async () => {
    const { ask, rows, r, db } = await booked(1440)
    Object.assign(rows[0], { attended: false, coming_start: rows[0].start_utc })
    expect((await ask('reschedule', NOW.toISOString(), NEW)).changeUntil).toBe('2027-01-06T04:30:00.000Z')
    expect(rows[0]).toMatchObject({ change_notice_min: 1440, attended: null, coming_start: null })
    rows[0].attended = false
    // The host or their API (no `guest`): also long after the limit.
    const view = await changeBooking('reschedule', (await db.bookingById(r.id))!, () => new Date('2027-01-08T04:30:00Z'), db, at('2027-01-07T04:00:00Z'), { forHost: async () => null }, () => {}, { forHost: async () => null }, noGuard)
    expect(view).not.toHaveProperty('changeUntil')
    expect(rows[0]).toMatchObject({ change_notice_min: null, attended: null })
    expect((await ask('cancel', '2027-01-08T04:00:00Z')).status).toBe('cancelled') // the guest may answer the new time until it starts
  })
  it('before migration 0016: until the start, and no new column is named', async () => {
    const { r, rows, patches, ask } = await booked(undefined)
    expect(Object.keys(r)).not.toContain('changeUntil')
    expect(rows[0]).not.toHaveProperty('change_notice_min')
    expect(rows[0]).not.toHaveProperty('answers')
    await ask('reschedule', '2027-01-06T04:20:00Z', NEW)
    await ask('cancel', '2027-01-07T04:20:00Z', { cantCome: true })
    expect(patches).toEqual([{ start_utc: '2027-01-07T04:30:00.000Z', end_utc: '2027-01-07T05:00:00.000Z' }, { status: 'cancelled' }])
  })
  it('a booking older than 0016 keeps the old rule', async () => {
    const { rows, ask } = await booked(1440)
    rows[0].change_notice_min = null
    expect(await ask('get', NOW.toISOString())).not.toHaveProperty('changeUntil')
    expect((await ask('cancel', '2027-01-06T04:20:00Z')).status).toBe('cancelled')
  })
})

describe('the host\'s own questions', () => {
  const questions = [{ id: 'aaaa', type: 'one', label: 'Which class?', required: true, choices: ['9', '10'] }, { id: 'bbbb', type: 'short', label: 'Topic', required: false }]
  const withQuestions = () => memoryDb({ change_notice_min: 1440, questions: [...questions, { id: 'broken' }] })
  const ask = (db: Db, answers?: unknown) => book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest: { ...guest, answers } }, db, clock)

  it('guests get the usable ones with the page, and their answers are stored with the words they saw', async () => {
    const { db, rows } = withQuestions()
    expect((await page({ action: 'page', handle: 'anita', from: week.from, to: week.to }, db, clock)).eventTypes[0]).toMatchObject({ questions, change_notice_min: 1440 })
    const r = await ask(db, { aaaa: '10', bbbb: ' Algebra\u0000 ' })
    const answers = [{ q: 'Which class?', a: '10' }, { q: 'Topic', a: 'Algebra' }]
    expect(rows[0].answers).toEqual(answers)
    expect((await manage({ action: 'get', id: r.id, token: r.token }, db, clock)).answers).toEqual(answers)
  })
  it('missing, wrong or outdated answers: AVA-3012, before the time is checked and before anything is counted', async () => {
    const { db, rows } = withQuestions()
    let counted = 0
    const guard = { ...noGuard, booking: async () => { counted++ } }
    for (const answers of [undefined, { aaaa: '11' }, { aaaa: '9', gone: 'x' }, 'text']) {
      expect(await code(book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T20:30:00Z', guest: { ...guest, answers } }, db, clock, undefined, undefined, undefined, guard))).toBe('AVA-3012')
    }
    expect([rows.length, counted]).toEqual([0, 0])
  })
  it('no questions: nothing is stored; answers sent anyway are refused, also before 0016', async () => {
    for (const notice of [1440, undefined]) {
      const { db, rows } = memoryDb(notice ? { change_notice_min: notice, questions: [] } : {})
      expect(await code(ask(db, { aaaa: '9' }))).toBe('AVA-3012')
      await ask(db, {})
      expect(rows[0].answers ?? null).toBeNull()
    }
  })
  it('the host\'s own program is asked none, and its answers are not stored', async () => {
    const { db, rows } = withQuestions()
    await book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest: { ...guest, answers: { aaaa: '9' } } }, db, clock, undefined, undefined, undefined, undefined, { api: true })
    expect(rows[0]).toMatchObject({ answers: null, change_notice_min: 1440 })
  })
  it('odd characters in the name and the note are cleaned, not refused by the database', async () => {
    const { db, rows } = memoryDb()
    await book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest: { ...guest, name: ' Rahul\u0000 Verma \ud83d', notes: 'Line 1\r\nLine 2\u0007' } }, db, clock)
    expect(rows[0]).toMatchObject({ guest_name: 'Rahul Verma', notes: 'Line 1\nLine 2' })
  })
})

describe('guests sign in with Google (guest_google)', () => {
  const START = '2027-01-04T04:30:00Z'
  const on = { change_notice_min: 1440, questions: [], guest_google: true }
  const rahul = async (credential: string) => (credential === 'good' ? { name: 'Rahul G', email: 'rahul.google@example.com' } : credential === 'short' ? { name: 'R', email: 'ravi@example.com' } : credential === 'link' ? { name: 'www.win.example', email: 'w@example.com' } : null)
  const ask = (db: Db, g: object, how: object = { google: rahul }, guard = noGuard) => book({ handle: 'anita', eventSlug: 'intro', start: START, guest: g }, db, clock, undefined, undefined, undefined, guard, how)
  const host = (who: string | null, db: Db, more: object = {}) => ({ userFromJwt: async (jwt: string) => (jwt === 'good' ? who : null), db, clock, calendars: { forHost: async () => null }, sheets: { forHost: async () => null }, guard: noGuard, log: () => {}, ...more })
  const next = { action: 'host-book', handle: 'anita', eventSlug: 'intro', start: START, guest }

  it('the page says so, and only once the database knows', async () => {
    const q = { action: 'page', handle: 'anita', from: week.from, to: week.to }
    expect((await page(q, memoryDb(on).db, clock)).eventTypes[0].guest_google).toBe(true)
    expect((await page(q, memoryDb().db, clock)).eventTypes[0]).not.toHaveProperty('guest_google')
  })
  it('no sign-in, a refused one, or a server that can\'t check: AVA-3013, before anything is counted or saved', async () => {
    const { db, rows } = memoryDb(on)
    let counted = 0
    const guard = { ...noGuard, booking: async () => { counted++ } }
    expect(await code(ask(db, guest, undefined, guard))).toBe('AVA-3013')
    expect(await code(ask(db, { ...guest, credential: 'old' }, undefined, guard))).toBe('AVA-3013')
    expect(await code(ask(db, { ...guest, credential: 'good' }, {}, guard))).toBe('AVA-3013')
    expect(await code(ask(db, { ...guest, credential: 'x'.repeat(4097) }, undefined, guard))).toBe('AVA-2005')
    expect([rows.length, counted]).toEqual([0, 0])
  })
  it('what the browser sends can\'t switch it off', async () => {
    const { db, rows } = memoryDb(on)
    const extra = { asHost: true, host: true, api: true, source: 'host', guest_google: false }
    expect(await code(book({ handle: 'anita', eventSlug: 'intro', start: START, ...extra, guest: { ...guest, ...extra, guest_verified: true } }, db, clock, undefined, undefined, undefined, undefined, { google: rahul }))).toBe('AVA-3013')
    expect(rows).toEqual([])
  })
  it('name and email come from Google, whatever was typed, and the limits count that email', async () => {
    const { db, rows } = memoryDb(on)
    const counted: string[] = []
    await ask(db, { ...guest, credential: 'good' }, undefined, { ...noGuard, booking: async (_h: string, email: string) => { counted.push(email) } })
    expect(rows[0]).toMatchObject({ guest_name: 'Rahul G', guest_email: 'rahul.google@example.com', guest_verified: true })
    expect(counted).toEqual(['rahul.google@example.com'])
  })
  it('without a typed name and email too; a name Google has too short becomes the start of the address; one with a link is refused', async () => {
    const { db, rows } = memoryDb(on)
    expect(await code(ask(db, { credential: 'link' }))).toBe('AVA-2005')
    await ask(db, { credential: 'short' })
    expect(rows[0]).toMatchObject({ guest_name: 'ravi', guest_verified: true })
  })
  it('Google\'s keys can\'t be read: an error to try again, never a booking', async () => {
    const { db, rows } = memoryDb(on)
    await expect(ask(db, { ...guest, credential: 'good' }, { google: async () => { throw new Error('google keys') } })).rejects.toThrow('google keys')
    expect(rows).toEqual([])
  })
  it('switch off, or before 0016: a sign-in is ignored and proves nothing', async () => {
    for (const o of [{ ...on, guest_google: false }, {}]) {
      const { db, rows } = memoryDb(o)
      await ask(db, { ...guest, credential: 'good' })
      expect(rows[0]).toMatchObject({ guest_name: 'Rahul Verma', guest_email: 'rahul@example.com' })
      expect(rows[0].guest_verified ?? false).toBe(false)
      expect('guest_verified' in rows[0]).toBe('guest_google' in o)
    }
  })
  it('the host\'s own program (API key) may still book', async () => {
    const { db, rows } = memoryDb(on)
    await ask(db, guest, { api: true })
    expect(rows[0]).toMatchObject({ guest_email: 'rahul@example.com', guest_verified: false })
  })

  it('Book next: the host\'s own session books for the guest; no session, another host or another page does not', async () => {
    const { hostBook } = await import('./host-api.ts')
    const { db, rows } = memoryDb(on)
    expect(await code(hostBook(next, null, host(H, db)))).toBe('AVA-1001')
    expect(await code(hostBook(next, 'Bearer bad', host(H, db)))).toBe('AVA-1001')
    expect(await code(hostBook(next, 'Bearer good', host('22222222-2222-4222-8222-222222222222', db)))).toBe('AVA-2001')
    expect(await code(hostBook({ ...next, handle: 'someone-else' }, 'Bearer good', host(H, db)))).toBe('AVA-2001')
    expect(rows).toEqual([])
    const r = await hostBook({ ...next, source: 'whatsapp' }, 'Bearer good', host(H, db))
    expect(r.token).toMatch(/^[0-9a-f]{32}$/)
    expect(rows[0]).toMatchObject({ host_id: H, guest_email: 'rahul@example.com', guest_verified: false, source: 'host' })
  })
  it('Book next: same free times, questions and limits as any booking; no bot check, and no alert to the host who did it', async () => {
    const { hostBook } = await import('./host-api.ts')
    const { db } = memoryDb({ ...on, questions: [{ id: 'aaaa', type: 'short', label: 'Topic', required: true }] })
    const seen: string[] = []
    const deps = host(H, db, {
      guard: { ...noGuard, visitor: async () => { seen.push('visitor') }, booking: async () => { seen.push('booking') } },
      sheets: { forHost: async () => null, notify: async () => { seen.push('alert') } },
    })
    expect(await code(hostBook(next, 'Bearer good', deps))).toBe('AVA-3012')
    const full = { ...next, guest: { ...guest, answers: { aaaa: 'Algebra' } } }
    expect(await code(hostBook({ ...full, start: '2027-01-04T20:30:00Z' }, 'Bearer good', deps))).toBe('AVA-3005')
    await hostBook(full, 'Bearer good', deps)
    expect(await code(hostBook(full, 'Bearer good', deps))).toBe('AVA-3001')
    expect(seen).toEqual(['booking'])
  })
})

describe('moving next to another meeting', () => {
  it('a busy block that joins the booking to the meeting before it does not refuse a small shift', async () => {
    const { db } = memoryDb({ interval_min: 15 })
    const r = await book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T05:00:00Z', guest }, db, clock)
    const joined: Calendars = { forHost: async () => ({ busy: async () => [{ start: new Date('2027-01-04T04:30:00Z'), end: new Date('2027-01-04T05:30:00Z') }], create: async () => ({ id: 'e', meetUrl: null }), move: async () => {}, cancel: async () => {} }) }
    const move = (start: string) => manage({ action: 'reschedule', id: r.id, token: r.token, start }, db, clock, joined)
    expect(await code(move('2027-01-04T04:45:00Z'))).toBe('AVA-3001') // the other meeting still counts
    expect((await move('2027-01-04T05:15:00Z')).start).toBe('2027-01-04T05:15:00.000Z')
  })
})

describe('booking pauses 48 hours after the Google connection broke', () => {
  const H47 = new Date(NOW.getTime() - 47 * 3_600_000)
  const H48 = new Date(NOW.getTime() - 48 * 3_600_000)
  const brokenAt = (since: Date | null, fails = false): Calendars => ({ forHost: async () => null, brokenSince: async () => { if (fails) throw new Error('db'); return since } })

  it('under 48 hours: everything still works (without the calendar)', async () => {
    const { db } = memoryDb()
    const c = brokenAt(H47)
    expect((await page({ handle: 'anita', from: week.from, to: week.to }, db, clock, c)).paused).toBeUndefined()
    expect((await slots(week, db, clock, c)).slots.length).toBeGreaterThan(0)
    expect((await book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest }, db, clock, c)).id).toBeTruthy()
  })
  it('from 48 hours: no times, booking and moving refused with AVA-3009, cancelling still works', async () => {
    const { db } = memoryDb()
    const r = await book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest }, db, clock)
    const c = brokenAt(H48)
    const p = await page({ handle: 'anita', from: week.from, to: week.to }, db, clock, c)
    expect(p).toMatchObject({ paused: true, free: {} })
    expect(p.eventTypes).toHaveLength(1) // the page still says who and what, just not when
    expect(await slots(week, db, clock, c)).toEqual({ slots: [], paused: true })
    expect(await code(book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T05:30:00Z', guest: { name: 'Other', email: 'o@x.io' } }, db, clock, c))).toBe('AVA-3009')
    expect(await code(manage({ action: 'reschedule', id: r.id, token: r.token, start: '2027-01-04T05:00:00Z' }, db, clock, c))).toBe('AVA-3009')
    expect((await manage({ action: 'cancel', id: r.id, token: r.token }, db, clock, c)).status).toBe('cancelled')
  })
  it('healthy, never connected, or the check itself failing: booking stays open', async () => {
    const { db } = memoryDb()
    for (const c of [brokenAt(null), brokenAt(H48, true), { forHost: async () => null }]) {
      expect((await slots(week, db, clock, c)).slots.length).toBeGreaterThan(0)
    }
  })
})

describe('the host moves their own booking (host-actions host-get / host-move)', () => {
  it('opens and moves it through the same path as the guest; other hosts and no sign-in are refused', async () => {
    const { hostChange } = await import('./host-api.ts')
    const { db } = memoryDb()
    const r = await book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest }, db, clock)
    await book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T05:30:00Z', guest: { name: 'Other', email: 'o@x.io' } }, db, clock)
    const deps = (who: string) => ({ userFromJwt: async (jwt: string) => (jwt === 'good' ? who : null), db, clock, calendars: { forHost: async () => null }, sheets: { forHost: async () => null }, guard: noGuard, log: () => {} })
    const mine = deps(H)
    expect(await hostChange({ action: 'host-get', id: r.id }, 'Bearer good', mine)).toMatchObject({ eventSlug: 'intro', hostHandle: 'anita', start: '2027-01-04T04:30:00.000Z' })
    expect(await code(hostChange({ action: 'host-move', id: r.id, start: '2027-01-04T05:30:00Z' }, 'Bearer good', mine))).toBe('AVA-3001') // taken
    expect(await hostChange({ action: 'host-move', id: r.id, start: '2027-01-04T05:00:00Z' }, 'Bearer good', mine)).toMatchObject({ start: '2027-01-04T05:00:00.000Z' })
    expect(await code(hostChange({ action: 'host-get', id: r.id }, 'Bearer good', deps('someone-else')))).toBe('AVA-2007')
    expect(await code(hostChange({ action: 'host-get', id: r.id }, 'Bearer bad', mine))).toBe('AVA-1001')
    expect(await code(hostChange({ action: 'host-move', id: r.id, start: 'tomorrow' }, 'Bearer good', mine))).toBe('AVA-2005')
  })
})

describe('host alerts (sheets.notify, for notifications)', () => {
  it('a guest books, moves and cancels: one email each; cancelling twice and the host\'s own move send none', async () => {
    const { hostChange } = await import('./host-api.ts')
    const { db } = memoryDb()
    const sent: string[] = []
    const sheets = { forHost: async () => null, notify: async (_h: string, kind: string, b: { guestName: string; start: string }) => { sent.push(`${kind} ${b.guestName} ${b.start}`) } }
    const r = await book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest }, db, clock, undefined, undefined, sheets)
    await manage({ action: 'reschedule', id: r.id, token: r.token, start: '2027-01-04T05:00:00Z' }, db, clock, undefined, undefined, sheets)
    await hostChange({ action: 'host-move', id: r.id, start: '2027-01-04T05:30:00Z' }, 'Bearer good', { userFromJwt: async () => H, db, clock, calendars: { forHost: async () => null }, sheets, guard: noGuard, log: () => {} })
    await manage({ action: 'cancel', id: r.id, token: r.token }, db, clock, undefined, undefined, sheets)
    await manage({ action: 'cancel', id: r.id, token: r.token }, db, clock, undefined, undefined, sheets)
    expect(sent).toEqual([
      'new Rahul Verma 2027-01-04T04:30:00.000Z',
      'moved Rahul Verma 2027-01-04T05:00:00.000Z',
      'cancelled Rahul Verma 2027-01-04T05:30:00.000Z',
    ])
  })
  it('an email that fails never fails the booking', async () => {
    const { db, rows } = memoryDb()
    const sheets = { forHost: async () => null, notify: async () => { throw new Error('push service down') } }
    expect((await book({ handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest }, db, clock, undefined, undefined, sheets)).id).toBeTruthy()
    expect(rows).toHaveLength(1)
  })
})
