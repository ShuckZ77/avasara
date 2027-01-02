import { describe, expect, it } from 'vitest'
import { freeStarts, recheck, schedulingContext, type HostData } from './scheduling.ts'

const H = 'host-1'
// Monday 4 Jan 2027, 08:00 IST. Hours Mon 09:00-12:00 IST, 30 min meetings, 2 h notice.
const NOW = new Date('2027-01-04T02:30:00Z')
const data = (): HostData => ({
  profile: { id: H, handle: 'anita', name: 'Anita', headline: null, time_zone: 'Asia/Kolkata', place: null, role: 'host', created_at: '' },
  eventTypes: [
    { id: 'e1', host_id: H, slug: 'intro', title: 'Intro', description: null, meeting: 'Meet', duration_min: 30, interval_min: null, buffer_before_min: 0,
      buffer_after_min: 0, min_notice_min: 120, window_days: 60, daily_cap: null, active: true, created_at: '' },
    { id: 'e2', host_id: H, slug: 'paused', title: 'P', description: null, meeting: 'Meet', duration_min: 30, interval_min: null, buffer_before_min: 0,
      buffer_after_min: 0, min_notice_min: 0, window_days: 60, daily_cap: null, active: false, created_at: '' },
  ],
  weekly: [{ host_id: H, weekday: 1, start_min: 540, end_min: 720 }],
  overrides: [],
  bookings: [
    { id: 'b1', event_type_id: 'e1', start_utc: '2027-01-04T05:00:00Z', end_utc: '2027-01-04T05:30:00Z', status: 'confirmed' }, // 10:30 IST
    { id: 'b2', event_type_id: 'e1', start_utc: '2027-01-04T05:30:00Z', end_utc: '2027-01-04T06:00:00Z', status: 'cancelled' }, // 11:00 IST, frees nothing
  ],
})
const day = [new Date('2027-01-03T18:30:00Z'), new Date('2027-01-04T18:30:00Z')] as const
const ist = (d: Date) => d.toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })

describe('shared scheduling (browser + server)', () => {
  it('free starts respect notice, hours and active bookings only', () => {
    const ctx = schedulingContext(data(), 'intro')
    expect(freeStarts(ctx, ...day, NOW).map(ist)).toEqual(['10:00', '11:00', '11:30']) // 10:30 booked; 11:00 was cancelled
  })
  it('a booking being moved frees its own slot', () => {
    const ctx = schedulingContext(data(), 'intro', 'b1')
    expect(freeStarts(ctx, ...day, NOW).map(ist)).toContain('10:30')
  })
  it('paused or unknown meeting types are refused (AVA-2002)', () => {
    expect(() => schedulingContext(data(), 'paused')).toThrow(expect.objectContaining({ code: 'AVA-2002' }))
    expect(() => schedulingContext(data(), 'nope')).toThrow(expect.objectContaining({ code: 'AVA-2002' }))
  })
  it('recheck refuses a taken time and accepts a free one', () => {
    const ctx = schedulingContext(data(), 'intro')
    expect(recheck(ctx, new Date('2027-01-04T05:00:00Z'), NOW)).toMatchObject({ ok: false, code: 'AVA-3001' })
    expect(recheck(ctx, new Date('2027-01-04T05:30:00Z'), NOW)).toMatchObject({ ok: true })
  })
  it('a booking brings the break of its own meeting type, also when that type is paused', () => {
    const d = data()
    d.eventTypes[1].buffer_after_min = 15 // the paused type
    d.bookings[0].event_type_id = 'e2'
    expect(freeStarts(schedulingContext(d, 'intro'), ...day, NOW).map(ist)).toEqual(['10:00', '11:30'])
    d.bookings[0].event_type_id = 'e1' // booked as the type without a break
    expect(freeStarts(schedulingContext(d, 'intro'), ...day, NOW).map(ist)).toEqual(['10:00', '11:00', '11:30'])
  })
  it('moving a booking ignores its own break too', () => {
    const d = data()
    Object.assign(d.eventTypes[0], { buffer_after_min: 15, interval_min: 30 })
    d.bookings[0].event_type_id = 'e1'
    expect(freeStarts(schedulingContext(d, 'intro'), ...day, NOW).map(ist)).toEqual(['11:30'])
    expect(freeStarts(schedulingContext(d, 'intro', 'b1'), ...day, NOW).map(ist)).toEqual(['10:00', '10:30', '11:00', '11:30'])
  })
})
