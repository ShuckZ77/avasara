import { describe, expect, it } from 'vitest'
import { changeUntil } from './changes.ts'

describe('until when a guest may move or cancel', () => {
  const until = (notice: number | null | undefined, created: string) => changeUntil({ start_utc: '2027-01-10T10:00:00Z', created_at: created, change_notice_min: notice }).toISOString()
  it('the stored hours before the start', () => {
    expect(until(1440, '2027-01-02T00:00:00Z')).toBe('2027-01-09T10:00:00.000Z')
    expect(until(60, '2027-01-02T00:00:00Z')).toBe('2027-01-10T09:00:00.000Z')
  })
  it('booked inside the cut-off: 15 minutes to fix a mistake, but never past the start', () => {
    expect(until(1440, '2027-01-10T08:00:00Z')).toBe('2027-01-10T08:15:00.000Z')
    expect(until(1440, '2027-01-10T09:55:00Z')).toBe('2027-01-10T10:00:00.000Z')
  })
  it('no rule stored (older bookings, ones the host moved, or "the meeting starts"): until the start', () => {
    for (const rule of [null, undefined, 0]) expect(until(rule, '2027-01-02T00:00:00Z')).toBe('2027-01-10T10:00:00.000Z')
  })
  it('reads times the way the database writes them', () => {
    expect(changeUntil({ start_utc: '2027-01-10T10:00:00+00:00', created_at: '2027-01-02T00:00:00.123456+00:00', change_notice_min: 60 }).toISOString()).toBe('2027-01-10T09:00:00.000Z')
  })
})
