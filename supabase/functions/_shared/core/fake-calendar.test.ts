import { describe, expect, it } from 'vitest'
import { FakeCalendar } from './fake-calendar.ts'

const r = (s: string, e: string) => ({ start: new Date(s), end: new Date(e) })

describe('FakeCalendar', () => {
  it('returns busy blocks in range and treats created events as busy', async () => {
    const cal = new FakeCalendar([r('2027-01-04T04:00:00Z', '2027-01-04T05:00:00Z')])
    const day = r('2027-01-04T00:00:00Z', '2027-01-05T00:00:00Z')
    expect(await cal.freeBusy(day)).toHaveLength(1)

    const ev = await cal.createEvent({
      bookingId: 'b1', start: new Date('2027-01-04T06:00:00Z'), end: new Date('2027-01-04T06:30:00Z'),
      title: 'Intro call', guest: { name: 'Asha', email: 'asha@example.com' }, meeting: 'google_meet',
    })
    expect(ev.joinUrl).toContain('b1')
    expect(await cal.freeBusy(day)).toHaveLength(2)

    await cal.cancelEvent(ev.eventId)
    expect(await cal.freeBusy(day)).toHaveLength(1)
  })

  it('same bookingId twice does not create a duplicate (idempotent)', async () => {
    const cal = new FakeCalendar()
    const e = { bookingId: 'b2', start: new Date('2027-01-04T06:00:00Z'), end: new Date('2027-01-04T06:30:00Z'), title: 'x', guest: { name: 'a', email: 'a@x.test' }, meeting: 'none' as const }
    const a = await cal.createEvent(e)
    const b = await cal.createEvent(e)
    expect(b.eventId).toBe(a.eventId)
    expect(b.joinUrl).toBeUndefined()
  })
})
