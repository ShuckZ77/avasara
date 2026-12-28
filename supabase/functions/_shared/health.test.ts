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

describe('calendar alerts: an email when it breaks and when booking pauses, not every 6 hours', () => {
  const H = 3_600_000, now = 100 * H
  const broke = (hoursAgo: number) => [new Date(now - hoursAgo * H)]
  it.each([[0, true], [6.9, true], [7, false], [30, false], [48, true], [54.9, true], [55, false], [200, false]])('broken %s hours ago: alert %s', (h, alert) => {
    expect(alertNow(broke(h as number), now)).toBe(alert)
  })
  it('any one host in an alert window is enough; none broken, no alert', () => {
    expect(alertNow([...broke(30), ...broke(1)], now)).toBe(true)
    expect(alertNow([], now)).toBe(false)
  })
})
