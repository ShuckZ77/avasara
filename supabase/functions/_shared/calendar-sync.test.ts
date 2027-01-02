// Two people changing one booking at the same moment: whatever order the calls reach Google in, Google must end up right.
// Runs the real booking code and the real Google client against a small Google calendar.
import { describe, expect, it } from 'vitest'
import { book, changeBooking, type BookingRecord, type Calendars, type Db, type HostCalendar } from './booking-api.ts'
import type { HostData } from './core/scheduling.ts'
import { cancelEvent, createEvent, eventIdFor, moveEvent } from './google.ts'
import { noGuard } from './guard.ts'
import { hostActions } from './host-api.ts'

const H = '11111111-1111-4111-8111-111111111111'
const clock = { now: () => new Date('2027-01-04T02:30:00Z') }
const AT = { first: '2027-01-05T04:30:00.000Z', second: '2027-01-05T05:30:00.000Z', third: '2027-01-05T06:00:00.000Z' }

function setup() {
  const rows: BookingRecord[] = []
  const events = new Map<string, { id: string; status: string; start: { dateTime: string }; end: { dateTime: string } }>()
  const invites: string[] = [], jobs: (() => Promise<void>)[] = []
  /** Runs once, just before or after Google handles the next call with that method. */
  const hook: { before?: [string, () => Promise<unknown>]; after?: [string, () => Promise<unknown>] } = {}
  const fire = async (when: 'before' | 'after', method: string) => {
    const h = hook[when]
    if (h?.[0] === method) { delete hook[when]; await h[1]() }
  }
  const eventType = { id: 'e1', host_id: H, slug: 'intro', title: 'Intro', description: null, meeting: 'Google Meet', duration_min: 30, interval_min: null, buffer_before_min: 0, buffer_after_min: 0, min_notice_min: 0, window_days: 60, daily_cap: null, active: true, created_at: '' }
  const host = (): HostData => ({
    profile: { id: H, handle: 'anita', name: 'Anita', headline: null, time_zone: 'Asia/Kolkata', place: null, role: 'host', created_at: '' }, eventTypes: [eventType],
    weekly: [1, 2, 3, 4, 5].map((weekday) => ({ host_id: H, weekday, start_min: 540, end_min: 720 })), overrides: [], bookings: rows.filter((r) => r.status === 'confirmed').map((r) => ({ ...r })),
  })
  const db: Db = {
    hostByHandle: async () => host(), hostById: async () => host(),
    // Times as the real database writes them, which is not how we do.
    bookingById: async (id) => { const r = rows.find((x) => x.id === id); return r ? { ...r, start_utc: r.start_utc.replace('.000Z', '+00:00'), end_utc: r.end_utc.replace('.000Z', '+00:00') } : null },
    insertBooking: async (r) => { rows.push({ ...r, created_at: '', google_event_id: null, meet_url: null, google_calendar_id: null }) },
    updateBooking: async (id, patch) => { Object.assign(rows.find((r) => r.id === id)!, patch) },
  }
  const fetch = (async (input: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET', body = init.body ? JSON.parse(String(init.body)) : {}
    const id = new URL(input).pathname.split('/events/')[1]
    const answer = (status: number, value: unknown = {}) => new Response(status === 204 ? null : JSON.stringify(value), { status })
    await fire('before', method)
    const reply = () => {
      if (method === 'POST') {
        if (events.has(body.id)) return answer(409)
        events.set(body.id, { ...body, status: 'confirmed' }); invites.push(body.id)
        return answer(200, events.get(body.id))
      }
      const e = events.get(id)
      if (!e) return answer(404)
      if (method === 'DELETE') { if (e.status === 'cancelled') return answer(410); e.status = 'cancelled'; return answer(204) }
      if (method === 'PATCH' && e.status !== 'cancelled') Object.assign(e, body)
      return answer(200, e)
    }
    const r = reply()
    await fire('after', method)
    return r
  }) as typeof globalThis.fetch
  const g = { clientId: '', clientSecret: '', fetch }
  const cal: HostCalendar = {
    busy: async () => [], create: async (e) => ({ ...(await createEvent(g, 't', e)), calendarId: null }),
    move: (id, start, end) => moveEvent(g, 't', id, start, end), cancel: async (id) => (await cancelEvent(g, 't', id) === 'removed' ? 'removed' : 'gone'),
  }
  const calendars: Calendars = { forHost: async () => cal, later: (_what, work) => { jobs.push(work) } }
  return {
    rows, events, invites, hook,
    book: () => book({ handle: 'anita', eventSlug: 'intro', start: AT.first, guest: { name: 'Rahul V', email: 'r@example.com' } }, db, clock, calendars),
    cancel: () => hostActions({ action: 'cancel', id: rows[0].id }, 'Bearer x', { userFromJwt: async () => H, bookingById: db.bookingById, cancelBooking: (id) => db.updateBooking(id, { status: 'cancelled' }), saveNote: async () => {}, calendars, log: () => {} }),
    move: async (to: string) => changeBooking('reschedule', (await db.bookingById(rows[0].id))!, () => new Date(to), db, clock, calendars, () => {}, { forHost: async () => null }, noGuard),
    background: async () => { for (const work of jobs.splice(0)) await work() },
    live: () => [...events.values()].filter((e) => e.status !== 'cancelled').map((e) => new Date(e.start.dateTime).toISOString()),
  }
}

describe('two changes at the same moment', () => {
  it('cancelled while the event is being made: no event stays', async () => {
    const s = setup()
    s.hook.before = ['POST', s.cancel]
    await s.book(); await s.background()
    expect(s.live()).toEqual([])
  })
  it('cancelled while a move is on its way: no event stays, and the guest gets no second invite', async () => {
    const s = setup()
    await s.book()
    s.hook.before = ['PATCH', s.cancel]
    await s.move(AT.second); await s.background()
    expect(s.live()).toEqual([])
    expect(s.invites).toHaveLength(1)
  })
  it('moved while the event is being made: one event, at the new time', async () => {
    const s = setup()
    s.hook.before = ['POST', () => s.move(AT.second)]
    await s.book(); await s.background()
    expect(s.live()).toEqual([AT.second])
    expect(s.rows[0].start_utc).toBe(AT.second)
  })
  it('two moves that reach Google in the wrong order: the time that was saved last', async () => {
    const s = setup()
    await s.book()
    s.hook.before = ['PATCH', () => s.move(AT.third)]
    await s.move(AT.second); await s.background()
    expect(s.rows[0].start_utc).toBe(AT.third)
    expect(s.live()).toEqual([AT.third])
  })
  it('the event was made again but the answer got lost, then a cancel: that one is removed too', async () => {
    const s = setup()
    await s.book()
    const id = s.rows[0].id
    s.events.get(eventIdFor(id))!.status = 'cancelled' // the host deleted it in Google
    s.hook.after = ['POST', async () => { s.hook.after = ['POST', async () => { throw new Error('timeout') }] }]
    await s.move(AT.second)
    expect(s.live()).toEqual([AT.second]) // it is there, though we never heard
    await s.cancel()
    expect(s.live()).toEqual([])
    await s.background()
    expect(s.live()).toEqual([])
  })
})
