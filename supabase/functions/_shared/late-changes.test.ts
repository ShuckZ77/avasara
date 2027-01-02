// The host's time limit as people meet it: the invite, the guest's page, the host's alert, and events removed in Google.
import { describe, expect, it } from 'vitest'
import { book, manage, type BookingRecord, type Db } from './booking-api.ts'
import { inviteFor } from './calendar-sync.ts'
import type { HostData } from './core/scheduling.ts'
import { eventDeleted, type GoogleDeps } from './google.ts'
import { removedInGoogle, type RemovedDeps } from './host-api.ts'
import { alertFor } from './push-alert.ts'

const H = '11111111-1111-4111-8111-111111111111'
const NOW = '2027-01-04T02:30:00Z', START = '2027-01-06T04:30:00.000Z'
const at = (iso: string) => ({ now: () => new Date(iso) })

function setup(notice?: number) {
  const rows: BookingRecord[] = []
  const host = (): HostData => ({
    profile: { id: H, handle: 'anita', name: 'Anita Rao', headline: null, time_zone: 'Asia/Kolkata', place: null, role: 'host', created_at: '' },
    eventTypes: [{ id: 'e1', host_id: H, slug: 'intro', title: 'Intro call', description: null, meeting: 'Google Meet', duration_min: 30, interval_min: null, buffer_before_min: 0, buffer_after_min: 0, min_notice_min: 0, window_days: 60, daily_cap: null, active: true, created_at: '', ...(notice === undefined ? {} : { change_notice_min: notice }) }],
    weekly: [1, 2, 3, 4, 5].map((weekday) => ({ host_id: H, weekday, start_min: 540, end_min: 720 })), overrides: [], bookings: rows.filter((r) => r.status === 'confirmed'),
  })
  const db: Db = {
    hostByHandle: async () => host(), hostById: async () => host(), bookingById: async (id) => rows.find((r) => r.id === id) ?? null,
    insertBooking: async (r) => { rows.push({ ...r, created_at: NOW, google_event_id: null, meet_url: null }) },
    updateBooking: async (id, patch) => { Object.assign(rows.find((r) => r.id === id)!, patch) },
  }
  return { db, rows, booked: () => book({ handle: 'anita', eventSlug: 'intro', start: START, guest: { name: 'Rahul Verma', email: 'rahul@example.com' } }, db, at(NOW)) }
}

describe('the invite says until when', () => {
  const line = (change_notice_min?: number | null) => inviteFor({ id: 'b', guest_name: 'Rahul', guest_email: 'r@example.com', guest_phone: null, notes: null, change_notice_min } as BookingRecord,
    { title: 'Intro call', meeting: 'Google Meet' }, 'Anita Rao', null, 'https://example.org/b/1#2').description.split('<br><br>')[0]
  const LINK = 'Need to change it? <a href="https://example.org/b/1#2">Reschedule or cancel</a>'
  it.each([[1440, ' up to 24 hours before.'], [60, ' up to 1 hour before.'], [2880, ' up to 48 hours before.'], [0, ''], [null, ''], [undefined, '']])('%s minutes', (min, end) => {
    expect(line(min)).toBe(LINK + end)
  })
})

describe("the guest's page", () => {
  it('the server says when it is too late, and which rule counts for a new time', async () => {
    const { db, booked } = setup(1440)
    const r = await booked()
    const get = (now: string) => manage({ action: 'get', id: r.id, token: r.token }, db, at(now))
    expect(await get('2027-01-05T04:30:00Z')).toMatchObject({ changeNoticeMin: 1440 })
    expect(await get('2027-01-05T04:30:00Z')).not.toHaveProperty('late')
    expect((await get('2027-01-05T04:30:01Z')).late).toBe(true)
    expect(await get(START)).not.toHaveProperty('late') // started: another text
    const moved = await manage({ action: 'reschedule', id: r.id, token: r.token, start: '2027-01-04T05:30:00Z' }, db, at('2027-01-04T02:50:00Z'))
    expect(moved.late).toBe(true) // the new time is inside the limit, and the 15 minutes are over
  })
  it('no rule stored (before migration 0016): nothing about it', async () => {
    const { db, booked } = setup()
    const r = await booked()
    const view = await manage({ action: 'get', id: r.id, token: r.token }, db, at('2027-01-06T04:00:00Z'))
    expect(view).not.toHaveProperty('late')
    expect(view).not.toHaveProperty('changeNoticeMin')
  })
})

it('a late cancel frees the time: someone else can book it', async () => {
  const { db, rows, booked } = setup(1440)
  const r = await booked()
  await expect(booked()).rejects.toMatchObject({ code: 'AVA-3001' })
  await manage({ action: 'cancel', id: r.id, token: r.token, cantCome: true }, db, at('2027-01-06T03:00:00Z'))
  expect(rows[0]).toMatchObject({ status: 'cancelled', late_cancel: true })
  expect((await booked()).start).toBe(START)
})

it('the host\'s alert tells a late cancel from an ordinary one', async () => {
  const { db, booked } = setup(1440)
  const titles: string[] = []
  const cancel = async (now: string) => {
    const r = await booked()
    await manage({ action: 'cancel', id: r.id, token: r.token, cantCome: true }, db, at(now), undefined, undefined, { forHost: async () => null, notify: async (_h, kind, b) => { titles.push(alertFor(kind, b).title) } })
  }
  await cancel(NOW)
  await cancel('2027-01-06T04:00:00Z')
  expect(titles).toEqual(['Booking cancelled', "Can't come (late cancel)"])
})

describe('removed in Google', () => {
  const g = (status: number, body: unknown) => {
    const calls: string[] = []
    return { calls, g: { clientId: '', clientSecret: '', fetch: (async (u: string) => { calls.push(String(u)); return new Response(JSON.stringify(body), { status }) }) as unknown as typeof fetch } as GoogleDeps }
  }
  it('only an event Google itself calls cancelled counts; it is asked for nothing else', async () => {
    const gone = g(200, { status: 'cancelled', organizer: { self: true } })
    expect(await eventDeleted(gone.g, 'at', 'evt1', 'cal@group')).toBe(true)
    expect(gone.calls).toEqual(['https://www.googleapis.com/calendar/v3/calendars/cal%40group/events/evt1?fields=status,organizer/self'])
    expect(await eventDeleted(g(200, { status: 'confirmed' }).g, 'at', 'evt1')).toBe(false)
    expect(await eventDeleted(g(200, {}).g, 'at', 'evt1')).toBe(false)
    // Moved to another calendar: Google leaves this behind, and the meeting still happens.
    expect(await eventDeleted(g(200, { status: 'cancelled' }).g, 'at', 'evt1')).toBe(false)
    expect(await eventDeleted(g(200, { status: 'cancelled', organizer: {} }).g, 'at', 'evt1')).toBe(false)
    // "Not found" can also mean "this account may not see it" (another calendar, another Google account).
    await expect(eventDeleted(g(404, {}).g, 'at', 'evt1')).rejects.toThrow()
  })

  const deps = (deleted: (id: string) => Promise<boolean>, more: Partial<RemovedDeps> = {}) => {
    const log: unknown[] = []
    const d: RemovedDeps = {
      userFromJwt: async (jwt) => (jwt === 'good' ? H : null),
      upcomingEvents: async (host) => (host === H ? ['a', 'b', 'c'].map((id) => ({ id, google_event_id: `evt-${id}`, google_calendar_id: null })) : []),
      calendars: { forHost: async () => ({ busy: async () => [], create: async () => ({ id: '', meetUrl: null }), move: async () => {}, cancel: async () => {}, deleted }) },
      log: (l) => { log.push(l) }, ...more,
    }
    return { d, log }
  }
  it('names the bookings whose event is gone, and leaves out any Google could not answer', async () => {
    const { d, log } = deps(async (id) => { if (id === 'evt-c') throw new Error('down'); return id === 'evt-b' })
    expect(await removedInGoogle('Bearer good', d)).toEqual({ ids: ['b'] })
    expect(log).toHaveLength(1)
  })
  it('the whole calendar out of reach: one line in the log, not one per event', async () => {
    const { d, log } = deps(async () => { throw new Error('not found') })
    expect(await removedInGoogle('Bearer good', d)).toEqual({ ids: [] })
    expect(log).toEqual([{ calendar: 'removed', failed: 'Error', times: 3 }])
  })
  it('Google not connected, or broken: nothing, and no error', async () => {
    const yes = async () => true
    expect(await removedInGoogle('Bearer good', deps(yes, { calendars: { forHost: async () => null } }).d)).toEqual({ ids: [] })
    expect(await removedInGoogle('Bearer good', deps(yes, { calendars: { forHost: async () => { throw new Error('revoked') } } }).d)).toEqual({ ids: [] })
  })
  it('needs the host\'s own session', async () => {
    await expect(removedInGoogle(null, deps(async () => true).d)).rejects.toMatchObject({ code: 'AVA-1001' })
  })
})
