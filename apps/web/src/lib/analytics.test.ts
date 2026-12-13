import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bookingFunnel, clearEvents, readEvents, track, type TrackedEvent } from './analytics'

beforeEach(() => {
  clearEvents()
  sessionStorage.clear()
  Object.defineProperty(navigator, 'doNotTrack', { value: null, configurable: true })
})

describe('analytics', () => {
  it('stores events with session, time and width, and only allowed properties', () => {
    track('time_picked', { part: 'Morning', days_ahead: 2 })
    // A careless caller passing personal data: dropped at runtime.
    ;(track as (n: string, p: object) => void)('details_invalid', { fields: ['email'], email: 'rahul@example.com', name: 'Rahul' })
    const [a, b] = readEvents()
    expect(a).toMatchObject({ name: 'time_picked', props: { part: 'Morning', days_ahead: 2 } })
    expect(a.session).toHaveLength(8)
    expect(['phone', 'tablet', 'desktop']).toContain(a.width)
    expect(b.props).toEqual({ fields: ['email'] })
    expect(JSON.stringify(readEvents())).not.toContain('rahul')
  })

  it('records nothing when the browser asks not to be tracked', () => {
    Object.defineProperty(navigator, 'doNotTrack', { value: '1', configurable: true })
    track('demo_booked')
    expect(readEvents()).toEqual([])
  })

  it('keeps at most the last 500 events', () => {
    for (let i = 0; i < 520; i++) track('page_viewed', { path: '/' })
    expect(readEvents()).toHaveLength(500)
  })

  it('never throws when storage fails', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full') })
    expect(() => track('demo_booked')).not.toThrow()
    spy.mockRestore()
  })

  it('builds the booking funnel by unique sessions', () => {
    const ev = (name: TrackedEvent['name'], session: string): TrackedEvent => ({ name, session, props: {}, ts: '', width: 'phone' })
    const events = [
      ev('booking_page_opened', 'a'), ev('booking_page_opened', 'b'), ev('booking_page_opened', 'c'), ev('booking_page_opened', 'd'),
      ev('time_picked', 'a'), ev('time_picked', 'a'), ev('time_picked', 'b'),
      ev('details_started', 'a'),
      ev('booking_completed', 'a'),
    ]
    const f = bookingFunnel(events)
    expect(f.map((s) => s.sessions)).toEqual([4, 2, 1, 1])
    expect(f[1].ofStart).toBe(0.5)
    expect(f[2].ofPrevious).toBe(0.5)
  })
})
