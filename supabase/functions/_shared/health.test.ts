import { describe, expect, it } from 'vitest'
import { health } from './health.ts'

describe('health', () => {
  it('ok when the database answers, 503 (no details) when it does not', async () => {
    let t = 0
    const now = () => (t += 5)
    expect(await health({ pingDb: async () => {}, now })).toEqual({ status: 200, body: { ok: true, db: 'ok', ms: 5 } })
    const guarded = await health({ pingDb: async () => {}, now, protection: async () => ({ limits: 'on', botCheck: 'off' }) })
    expect(guarded.body).toMatchObject({ ok: true, limits: 'on', botCheck: 'off' })
    // A broken Google connection: the server is still ok, the page says "broken" and never how many or whose.
    expect((await health({ pingDb: async () => {}, now, brokenCalendars: async () => 2 })).body).toMatchObject({ ok: true, calendars: 'broken' })
    expect((await health({ pingDb: async () => {}, now, brokenCalendars: async () => 0 })).body).toMatchObject({ ok: true, calendars: 'ok' })
    const down = await health({ pingDb: async () => { throw new Error('connection refused at 10.0.0.1') }, now })
    expect(down).toEqual({ status: 503, body: { ok: false, db: 'down', ms: 5 } })
    expect(JSON.stringify(down)).not.toContain('10.0.0.1')
  })
})
