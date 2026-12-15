import { describe, expect, it } from 'vitest'
import { FIXED_COLS, SHEET_HEADER, sheetRow } from './sheet-row.ts'

describe('bookings sheet row (final layout)', () => {
  it('Booking ID first, real dates/times in the host zone, every free-text cell forced to text', () => {
    const row = sheetRow({
      id: 'f5612057-5fc5-4cd5-a626-1f2c8c212753', status: 'confirmed', start: '2026-12-15T03:30:00Z', end: '2026-12-15T03:45:00Z', timeZone: 'Asia/Kolkata',
      meeting: 'Demo Calls', guestName: '=HYPERLINK("http://evil")', guestEmail: 'r@x.io', guestPhone: '+91 98765 43210', notes: '@everyone hi',
      meetUrl: 'https://meet.google.com/abc-defg-hij', source: 'whatsapp', createdAt: '2026-12-14T15:35:00Z', updatedAt: '2026-12-14T16:00:00Z',
    })
    expect(row).toHaveLength(FIXED_COLS)
    expect(SHEET_HEADER[0]).toBe('booking_id')
    expect(SHEET_HEADER.every((h) => /^[a-z_]+$/.test(h))).toBe(true)
    expect(row).toEqual([
      "'f5612057-5fc5-4cd5-a626-1f2c8c212753", '2026-12-15', '09:00', '09:15', '15', "'Demo Calls", `'=HYPERLINK("http://evil")`, "'r@x.io",
      "'+91 98765 43210", 'Confirmed', "'@everyone hi", "'https://meet.google.com/abc-defg-hij", "'whatsapp", '2026-12-14 21:05', '2026-12-14 21:30',
    ])
  })
  it('missing optional values stay empty; cancelled and failed read as Cancelled', () => {
    const row = sheetRow({ id: 'x', status: 'failed', start: '2027-01-04T05:00:00Z', end: '2027-01-04T06:00:00Z', timeZone: 'UTC', meeting: 'M', guestName: 'G',
      guestEmail: 'e@x.io', guestPhone: null, notes: null, meetUrl: null, source: null, createdAt: '2027-01-01T00:00:00Z', updatedAt: '2027-01-01T00:00:00Z' })
    expect([row[8], row[9], row[10], row[11], row[12]]).toEqual(['', 'Cancelled', '', '', ''])
    expect(row[4]).toBe('60')
  })
})
