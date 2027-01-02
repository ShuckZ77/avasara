import { describe, expect, it } from 'vitest'
import { alertNow, health } from './health.ts'

describe('health', () => {
  it('ok when the database answers, 503 (no details) when it does not', async () => {
    let t = 0
    const now = () => (t += 5)
    expect(await health({ pingDb: async () => {}, now })).toEqual({ status: 200, body: { ok: true, db: 'ok', ms: 5 } })
    const guarded = await health({ pingDb: async () => {}, now, protection: async () => ({ limits: 'on', botCheck: 'off' }) })
    expect(guarded.body).toMatchObject({ ok: true, limits: 'on', botCheck: 'off' })
    // A broken Google connection: the server is still ok, the page says "broken" and never how many or whose.
    expect((await health({ pingDb: async () => {}, now, brokenCalendars: async () => [new Date(0)] })).body).toMatchObject({ ok: true, calendars: 'broken' })
    expect((await health({ pingDb: async () => {}, now, brokenCalendars: async () => [] })).body).toEqual(expect.objectContaining({ ok: true, calendars: 'ok' }))
    const down = await health({ pingDb: async () => { throw new Error('connection refused at 10.0.0.1') }, now })
    expect(down).toEqual({ status: 503, body: { ok: false, db: 'down', ms: 5 } })
    expect(JSON.stringify(down)).not.toContain('10.0.0.1')
  })
})

describe('health checks run side by side', () => {
  it('the three database checks start together; a wrong Google secret is shown but the server is still ok', async () => {
    let running = 0, most = 0
    const slow = <T,>(v: T) => async () => { most = Math.max(most, ++running); await new Promise((r) => setTimeout(r, 5)); running--; return v }
    const r = await health({ pingDb: slow(undefined), now: () => 0, protection: slow({ limits: 'on' as const, botCheck: 'on' as const }), brokenCalendars: slow([]), googleSetup: async () => false })
    expect(most).toBe(3)
    expect(r).toMatchObject({ status: 200, body: { ok: true, googleSetup: 'wrong' } })
    expect((await health({ pingDb: async () => {}, now: () => 0, googleSetup: async () => true })).body).toMatchObject({ googleSetup: 'ok' })
    expect((await health({ pingDb: async () => {}, now: () => 0, googleSetup: async () => undefined })).body).not.toHaveProperty('googleSetup')
  })
})

describe('calendar alerts: an email when it breaks and when booking pauses, not at every check', () => {
  const H = 3_600_000, now = 100 * H
  const broke = (hoursAgo: number) => [new Date(now - hoursAgo * H)]
  it.each([[0, true], [19.9, true], [20, false], [47.9, false], [48, true], [67.9, true], [68, false], [200, false]])('broken %s hours ago: alert %s', (h, alert) => {
    expect(alertNow(broke(h as number), now)).toBe(alert)
  })
  it("no gap between checks that GitHub has really had (up to 18.6 hours) can jump over a window", () => {
    for (let first = 0; first < 18.6; first += 0.5) {
      const alerts = [0, 1, 2, 3, 4].map((n) => first + n * 18.6).filter((h) => alertNow(broke(h), now))
      expect(alerts.some((h) => h < 48) && alerts.some((h) => h >= 48), `first check after ${first} h`).toBe(true)
    }
  })
  it('any one host in an alert window is enough; none broken, no alert', () => {
    expect(alertNow([...broke(30), ...broke(1)], now)).toBe(true)
    expect(alertNow([], now)).toBe(false)
  })
})
