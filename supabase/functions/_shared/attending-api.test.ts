import { beforeEach, describe, expect, it } from 'vitest'
import { attending, type AttendingDeps, type AttendingRow } from './attending-api.ts'
import type { BookingRecord, Db } from './booking-api.ts'
import { noGuard } from './guard.ts'

const H = '11111111-1111-4111-8111-111111111111'
const MINE = '22222222-2222-4222-8222-222222222222', OTHERS = '33333333-3333-4333-8333-333333333333'
const NOW = new Date('2027-01-04T02:30:00Z') // Monday 08:00 IST
let rows: BookingRecord[], calls: string[], d: AttendingDeps
const code = async (p: Promise<unknown>) => { try { await p } catch (e) { return (e as { code?: string }).code ?? String(e) } return 'ok' }

beforeEach(() => {
  calls = []
  const row = (id: string, guest_email: string, start_utc: string, end_utc: string): BookingRecord => ({
    id, host_id: H, event_type_id: 'e1', guest_name: 'G', guest_email, guest_phone: '+91 98765 43210', notes: 'private to host and guest', start_utc, end_utc,
    status: 'confirmed', source: null, manage_token_hash: 'hash', google_event_id: 'g1', meet_url: 'https://meet.google.com/abc-defg-hij', created_at: NOW.toISOString(),
  })
  rows = [row(MINE, 'Ravi@Example.com', '2027-01-04T04:30:00Z', '2027-01-04T05:00:00Z'), row(OTHERS, 'someone@else.io', '2027-01-04T05:30:00Z', '2027-01-04T06:00:00Z')]
  const host = async () => ({
    profile: { id: H, handle: 'anita', name: 'Anita Rao', headline: null, time_zone: 'Asia/Kolkata', place: null, role: 'host' as const, created_at: '' },
    eventTypes: [{ id: 'e1', host_id: H, slug: 'intro', title: 'Intro', description: 'Bring questions.', meeting: 'Google Meet', duration_min: 30, interval_min: null, buffer_before_min: 0, buffer_after_min: 0, min_notice_min: 0, window_days: 60, daily_cap: null, active: true, created_at: '' }],
    weekly: [{ host_id: H, weekday: 1, start_min: 540, end_min: 720 }], overrides: [], bookings: rows.filter((r) => r.status === 'confirmed'),
  })
  const db: Db = {
    hostByHandle: host, hostById: host, bookingById: async (id) => rows.find((r) => r.id === id) ?? null,
    insertBooking: async () => {}, updateBooking: async (id, p) => { Object.assign(rows.find((r) => r.id === id)!, p) },
  }
  d = {
    confirmedEmail: async (jwt) => (jwt === 'ravi' ? 'ravi@example.com' : null),
    bookingsFor: async (email) => rows.filter((r) => r.guest_email.toLowerCase() === email).map((r): AttendingRow => ({
      ...r, meeting: { slug: 'intro', title: 'Intro', description: 'Bring questions.', duration_min: 30, meeting: 'Google Meet', join_link: null }, host: { name: 'Anita Rao', handle: 'anita', time_zone: 'Asia/Kolkata', place: null },
    })),
    db, clock: { now: () => NOW }, sheets: { forHost: async () => null }, guard: noGuard, log: () => {},
    calendars: { forHost: async () => ({ busy: async () => [], create: async () => ({ id: '', meetUrl: null }), move: async () => { calls.push('move') }, cancel: async () => { calls.push('cancel') } }) },
  }
})

describe("I'm attending", () => {
  it('lists only bookings made with my confirmed email, without the guest fields the host sees', async () => {
    const r = await attending({ action: 'attending' }, 'Bearer ravi', d) as { bookings: object[] }
    expect(r.bookings).toHaveLength(1)
    expect(r.bookings[0]).toMatchObject({ id: MINE, hostName: 'Anita Rao', eventTitle: 'Intro', description: 'Bring questions.', invited: true })
    expect(JSON.stringify(r)).not.toMatch(/98765|private to|hash|else\.io/)
  })
  it('an in-person meeting shows its address, unless it is cancelled', async () => {
    const row = (await d.bookingsFor('ravi@example.com', NOW, 1))[0]
    const list = async (o: Partial<AttendingRow>) => (await attending({ action: 'attending' }, 'Bearer ravi', { ...d, bookingsFor: async () => [{ ...row, meeting: { ...row.meeting, meeting: 'In person', address: '12 MG Road' }, ...o }] }) as { bookings: { address?: string }[] }).bookings[0].address
    expect([await list({}), await list({ status: 'cancelled' })]).toEqual(['12 MG Road', undefined])
  })
  it('the host\'s time limit holds here too; "I can\'t come" still cancels, and is marked', async () => {
    Object.assign(rows[0], { change_notice_min: 1440, late_cancel: false, created_at: '2027-01-01T00:00:00Z' })
    expect(await code(attending({ action: 'attending-cancel', id: MINE }, 'Bearer ravi', d))).toBe('AVA-3011')
    await attending({ action: 'attending-cancel', id: MINE, cantCome: true }, 'Bearer ravi', d)
    expect(rows[0]).toMatchObject({ status: 'cancelled', late_cancel: true })
  })
  it('moves and cancels my own, telling Google; capital letters in the email do not matter', async () => {
    expect(await attending({ action: 'attending-get', id: MINE }, 'Bearer ravi', d)).toMatchObject({ id: MINE, status: 'confirmed' })
    expect(await attending({ action: 'attending-move', id: MINE, start: '2027-01-04T05:00:00.000Z' }, 'Bearer ravi', d)).toMatchObject({ start: '2027-01-04T05:00:00.000Z' })
    expect(await attending({ action: 'attending-cancel', id: MINE }, 'Bearer ravi', d)).toMatchObject({ status: 'cancelled' })
    expect(calls).toEqual(['move', 'cancel'])
  })
  it("someone else's booking looks missing; an email in the request is ignored; no session is refused", async () => {
    for (const action of ['attending-get', 'attending-cancel', 'attending-move']) {
      expect(await code(attending({ action, id: OTHERS, email: 'someone@else.io', start: '2027-01-04T05:00:00.000Z' }, 'Bearer ravi', d)), action).toBe('AVA-2007')
    }
    expect(await attending({ action: 'attending', email: 'someone@else.io' }, 'Bearer ravi', d)).toMatchObject({ bookings: [{ id: MINE }] })
    expect(await code(attending({ action: 'attending' }, 'Bearer stranger', d))).toBe('AVA-1001')
    expect(await code(attending({ action: 'attending' }, null, d))).toBe('AVA-1001')
    expect(rows.map((r) => r.status)).toEqual(['confirmed', 'confirmed'])
  })
  it('once it has started, my meeting can be seen but not moved or cancelled', async () => {
    d.clock = { now: () => new Date('2027-01-04T04:30:00Z') }
    for (const action of ['attending-cancel', 'attending-move']) expect(await code(attending({ action, id: MINE, start: '2027-01-11T05:00:00.000Z' }, 'Bearer ravi', d)), action).toBe('AVA-3010')
    expect(await attending({ action: 'attending-get', id: MINE }, 'Bearer ravi', d)).toMatchObject({ status: 'confirmed' })
    expect(calls).toEqual([])
  })
  it('a bad time or id is refused', async () => {
    expect(await code(attending({ action: 'attending-move', id: MINE, start: 'tomorrow' }, 'Bearer ravi', d))).toBe('AVA-2005')
    expect(await code(attending({ action: 'attending-get', id: 'x' }, 'Bearer ravi', d))).toBe('AVA-2007')
  })
})
