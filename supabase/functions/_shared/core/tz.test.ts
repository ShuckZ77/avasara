import { describe, expect, it } from 'vitest'
import { addDays, isValidTimeZone, offsetMinutes, toZoned, weekdayOf, zonedToUtc } from './tz.ts'

const iso = (d: Date) => d.toISOString()

describe('tz', () => {
  it('Kolkata is UTC+5:30 all year (no DST)', () => {
    expect(offsetMinutes(new Date('2027-01-15T00:00:00Z'), 'Asia/Kolkata')).toBe(330)
    expect(offsetMinutes(new Date('2027-07-15T00:00:00Z'), 'Asia/Kolkata')).toBe(330)
    expect(iso(zonedToUtc('2027-01-04', '09:00', 'Asia/Kolkata'))).toBe('2027-01-04T03:30:00.000Z')
  })

  it('New York switches offset on 14 Mar and 7 Nov 2027', () => {
    expect(iso(zonedToUtc('2027-03-12', '09:00', 'America/New_York'))).toBe('2027-03-12T14:00:00.000Z')
    expect(iso(zonedToUtc('2027-03-15', '09:00', 'America/New_York'))).toBe('2027-03-15T13:00:00.000Z')
    expect(iso(zonedToUtc('2027-11-05', '09:00', 'America/New_York'))).toBe('2027-11-05T13:00:00.000Z')
    expect(iso(zonedToUtc('2027-11-08', '09:00', 'America/New_York'))).toBe('2027-11-08T14:00:00.000Z')
  })

  it('a time inside the spring-forward gap moves forward, not backward', () => {
    // 02:30 does not exist in New York on 14 Mar 2027 (clocks jump 02:00 -> 03:00).
    const t = zonedToUtc('2027-03-14', '02:30', 'America/New_York')
    expect(toZoned(t, 'America/New_York').time).toBe('03:30')
  })

  it('a repeated time in the fall-back overlap uses the first occurrence', () => {
    // 01:30 happens twice in New York on 7 Nov 2027; the first is EDT (UTC-4).
    expect(iso(zonedToUtc('2027-11-07', '01:30', 'America/New_York'))).toBe('2027-11-07T05:30:00.000Z')
  })

  it('round-trips wall-clock time', () => {
    const t = zonedToUtc('2027-06-01', '17:45', 'Europe/London')
    expect(toZoned(t, 'Europe/London')).toMatchObject({ date: '2027-06-01', time: '17:45', weekday: 2 })
  })

  it("'24:00' means the end of that day", () => {
    expect(iso(zonedToUtc('2027-01-04', '24:00', 'Asia/Kolkata'))).toBe('2027-01-04T18:30:00.000Z')
  })

  it('date helpers', () => {
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01')
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
    expect(weekdayOf('2027-01-04')).toBe(1)
    expect(isValidTimeZone('Asia/Kolkata')).toBe(true)
    expect(isValidTimeZone('Mars/Base')).toBe(false)
  })
})
