import { describe, expect, it } from 'vitest'
import { checkBookable } from './booking.ts'
import { zonedToUtc } from './tz.ts'

const IST = 'Asia/Kolkata'
const at = (t: string, d = '2027-01-04') => zonedToUtc(d, t, IST)
const base = {
  rules: { durationMin: 30, minNoticeMin: 60, dailyCap: 2 },
  hostTimeZone: IST,
  weeklyHours: [{ weekday: 1, start: '09:00', end: '12:00' }],
  busy: [{ start: at('10:00'), end: at('10:30') }],
  bookings: [],
  now: at('08:00'),
}

describe('checkBookable', () => {
  it('accepts a genuinely free slot and returns its end', () => {
    const r = checkBookable(base, at('09:30'))
    expect(r).toEqual({ ok: true, end: at('10:00') })
  })
  it('rejects a slot taken by the calendar or another booking with AVA-3001', () => {
    expect(checkBookable(base, at('10:00'))).toMatchObject({ ok: false, code: 'AVA-3001', reason: 'google_busy' })
    const booked = { ...base, bookings: [{ start: at('11:00'), end: at('11:30') }] }
    expect(checkBookable(booked, at('11:00'))).toMatchObject({ ok: false, code: 'AVA-3001', reason: 'booked' })
  })
  it('rejects tampered or rule-breaking times with AVA-3005', () => {
    expect(checkBookable(base, at('03:00'))).toMatchObject({ ok: false, code: 'AVA-3005' }) // outside hours
    expect(checkBookable(base, at('09:10'))).toMatchObject({ ok: false, code: 'AVA-3005', reason: 'not_a_slot' }) // off-grid
    expect(checkBookable({ ...base, now: at('09:00') }, at('09:30'))).toMatchObject({ ok: false, code: 'AVA-3005', reason: 'min_notice' })
    const full = { ...base, bookings: [{ start: at('09:00'), end: at('09:30') }, { start: at('11:30'), end: at('12:00') }] }
    expect(checkBookable(full, at('10:30'))).toMatchObject({ ok: false, code: 'AVA-3005', reason: 'daily_cap' })
  })
})
