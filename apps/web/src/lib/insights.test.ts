import { afterEach, describe, expect, it, vi } from 'vitest'
import type { HostBooking } from '@/data/store'
import { track, setSinks, localSink } from './analytics'
import { remoteSink } from './analytics-remote'
import { insights } from './insights'
import { currentSource, tagged } from './source'

const NOW = new Date('2027-01-31T06:00:00Z')
const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000)
const b = (made: number, o: Partial<HostBooking> = {}): HostBooking => ({
  id: String(made), eventTitle: 'x', durationMin: 30, meeting: 'Google Meet', guestName: 'g', guestEmail: 'g@x.io', status: 'confirmed',
  createdAt: ago(made), start: new Date('2027-02-02T12:30:00Z'), end: new Date('2027-02-02T13:00:00Z'), ...o,
})

describe('insights', () => {
  it('compares 4 weeks with the 4 before, in the host\'s days, and finds times and sources', () => {
    const r = insights([b(0, { source: 'whatsapp' }), b(1, { source: 'whatsapp' }), b(27, { status: 'cancelled' }), b(28), b(55), b(56)],
      [{ day: '2027-01-30', src: 'whatsapp', views: 8 }, { day: '2027-01-10', src: '', views: 2 }, { day: '2026-12-20', src: '', views: 4 }], NOW, 'Asia/Kolkata')
    expect(r).toMatchObject({ bookings: { now: 3, before: 2 }, cancelled: { now: 1, before: 0 }, views: { now: 10, before: 4 }, conversion: 30, viewsSince: null })
    expect(r.weeks.map((w) => w.bookings)).toEqual([1, 0, 0, 1, 1, 0, 0, 2])
    expect(r.weeks[7].from).toBe('2027-01-25')
    expect(r.topTimes[0]).toEqual({ weekday: 2, hour: 18, count: 4 }) // Tue 6 pm IST
    expect(r.sources).toEqual([{ src: '', count: 3 }, { src: 'whatsapp', count: 2 }])
  })
  it('says when counting began instead of inventing a rate', () => {
    expect(insights([b(1), b(2)], [{ day: '2027-01-30', src: '', views: 50 }], NOW, 'UTC')).toMatchObject({ conversion: null, viewsSince: '2027-01-30' })
    expect(insights([], [], NOW, 'UTC')).toMatchObject({ conversion: null, viewsSince: null, topTimes: [] })
  })
})

describe('where visits go', () => {
  afterEach(() => { setSinks([localSink]); sessionStorage.clear(); localStorage.clear(); window.history.replaceState(null, '', '/') })
  it('remembers a clean ?src= tag for the tab', () => {
    expect(currentSource(tagged('https://x.io/u/anita', 'qr'))).toBe('qr')
    expect(currentSource('https://x.io/b/1')).toBe('qr')
    sessionStorage.clear()
    expect(currentSource('https://x.io/?src=<script>')).toBeUndefined()
  })
  it('sends one batch when the page is left, with the host\'s link name', () => {
    const beacon = vi.fn((_u: string, _b: string) => true)
    Object.defineProperty(navigator, 'sendBeacon', { value: beacon, configurable: true })
    window.history.replaceState(null, '', '/u/Anita')
    setSinks([remoteSink({ url: 'https://p.supabase.co', key: 'k', region: 'r1' })])
    track('booking_page_opened', { host_known: true, src: 'qr' })
    track('details_started')
    expect(beacon).not.toHaveBeenCalled()
    window.dispatchEvent(new Event('pagehide'))
    window.dispatchEvent(new Event('pagehide'))
    expect(beacon).toHaveBeenCalledTimes(1)
    expect(beacon.mock.calls[0][0]).toBe('https://p.supabase.co/functions/v1/track?forceFunctionRegion=r1')
    expect(JSON.parse(beacon.mock.calls[0][1])).toMatchObject({ width: 'desktop', events: [{ name: 'booking_page_opened', handle: 'anita', props: { src: 'qr' } }, { name: 'details_started' }] })
  })
})
