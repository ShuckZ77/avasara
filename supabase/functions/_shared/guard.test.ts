// Limits and bot check: who gets refused, and that our own trouble never blocks a guest.
import { describe, expect, it } from 'vitest'
import { book, manage, slots, type BookingRecord, type Db } from './booking-api.ts'
import { LIMITS } from './core/limits.ts'
import { inbox, keyedHash, makeGuard, visitorAddress, type Guard, type GuardDeps } from './guard.ts'
import { jsonEndpoint } from './http.ts'

const codeOf = async (p: Promise<unknown>) => { try { await p } catch (e) { return (e as { code?: string }).code ?? String(e) } return 'ok' }

/** In-memory twin of SQL take_limits (the real one is tested in schema.test.ts). */
function counter() {
  const hits = new Map<string, number>()
  const take = async (keys: string[], limits: number[]) => {
    for (const [i, k] of keys.entries()) {
      hits.set(k, (hits.get(k) ?? 0) + 1)
      if (hits.get(k)! > limits[i]) return i + 1
    }
    return 0
  }
  return { hits, take }
}
function setup(o: Partial<GuardDeps> = {}, verdict: unknown = { success: true, action: 'book', hostname: 'bookavasara.pages.dev' }) {
  const logs: Record<string, unknown>[] = []
  const asked: unknown[] = []
  const c = counter()
  const guard = makeGuard({
    address: '203.0.113.7', hash: (v) => keyedHash('test', v), take: c.take, log: (l) => logs.push(l),
    fetch: (async (_u: string, init: RequestInit) => { asked.push(JSON.parse(String(init.body))); if (verdict instanceof Error) throw verdict; return new Response(JSON.stringify(verdict)) }) as typeof fetch,
    ...o,
  })
  return { guard, logs, asked, hits: c.hits }
}

describe('visitor address', () => {
  it('trusts only the header Cloudflare sets; IPv6 counts the whole /64 home network', () => {
    const at = (h: Record<string, string>) => visitorAddress(new Headers(h))
    expect(at({ 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-for': '1.1.1.1' })).toBe('203.0.113.7')
    expect(at({ 'x-forwarded-for': '1.1.1.1' })).toBeNull()
    expect(at({ 'cf-connecting-ip': '2401:4900:1c2a:0b3d:1:2:3:4' })).toBe('2401:4900:1c2a:b3d::/64')
    expect(at({ 'cf-connecting-ip': '2401:4900:1c2a:b3d::9' })).toBe('2401:4900:1c2a:b3d::/64')
    expect(at({ 'cf-connecting-ip': '2401:db8::1' })).toBe('2401:db8:0:0::/64')
  })
  it('one inbox is one person (gmail dots and +tags)', () => {
    expect(inbox('Asha.K+work@Gmail.com')).toBe('ashak@gmail.com')
    expect(inbox('a.b+x@example.com')).toBe('a.b@example.com')
  })
})

describe('limits', () => {
  it('refuses the attempt after the limit, and stores no address or email', async () => {
    const { guard, hits, logs } = setup()
    for (let i = 0; i < LIMITS.email[0][0]; i++) await guard.booking(`host${i}`, 'asha@example.com')
    expect(await codeOf(guard.booking('other', 'ASHA+1@example.com'))).toBe('AVA-3004')
    expect(await codeOf(guard.booking('other', 'ravi@example.com'))).toBe('ok')
    for (let i = 0; i < LIMITS.slots[0][0]; i++) await guard.visitor('slots')
    expect(await codeOf(guard.visitor('slots'))).toBe('AVA-3004')
    expect(await codeOf(guard.visitor('manage'))).toBe('ok') // each action has its own count
    expect(JSON.stringify([...hits.keys(), logs])).not.toMatch(/asha|203\.0\.113/i)
    expect(logs).toContainEqual({ limited: 'email' })
  })
  it('says what happened and how long to wait, hour or day', async () => {
    const at = async (n: number) => setup({ take: async () => n }).guard.booking('h', 'a@b.io').catch((e: Error) => e.message)
    expect(await at(1)).toBe('This email has made a lot of bookings. Try again in about an hour, or message the host directly.')
    expect(await at(2)).toContain('Try again tomorrow')
    expect(await at(3)).toContain('This page is very busy right now. Try again in about an hour')
    expect(await setup({ take: async () => 1 }).guard.move('b').catch((e: Error) => e.message)).toContain('moved 6 times today')
  })
  it('counted visits also have a daily limit', async () => {
    const seen: [number[], number[]][] = []
    await setup({ take: async (_k, most, secs) => { seen.push([most, secs]); return 0 } }).guard.visitor('track')
    expect(seen).toEqual([[[120, 300], [600, 86_400]]])
  })
  it('a missing counter table never blocks a guest, but is logged', async () => {
    const { guard, logs } = setup({ take: async () => { throw { code: 'PGRST202' } } })
    expect(await codeOf(guard.visitor('book'))).toBe('ok')
    expect(logs).toContainEqual({ limits: 'unavailable', dbCode: 'PGRST202' })
  })
})

describe('bot check', () => {
  const on = { botSecret: 'secret' }
  it('off without a secret; on: asks Cloudflare only for bookings', async () => {
    expect(await codeOf(setup().guard.visitor('book'))).toBe('ok')
    const { guard, asked } = setup(on)
    await guard.visitor('slots')
    expect(asked).toHaveLength(0)
    expect(await codeOf(guard.visitor('book', 'pass'))).toBe('ok')
    expect(asked).toEqual([{ secret: 'secret', response: 'pass' }])
  })
  it('refuses no token, a bad or used token, and a pass made for another site or form', async () => {
    expect(await codeOf(setup(on).guard.visitor('book'))).toBe('AVA-3008')
    for (const v of [
      { success: false, 'error-codes': ['timeout-or-duplicate'] },
      { success: false, 'error-codes': ['invalid-input-response'] },
      { success: true, action: 'book', hostname: 'evil.example.com' },
      { success: true, action: 'login', hostname: 'bookavasara.pages.dev' },
    ]) expect(await codeOf(setup(on, v).guard.visitor('book', 'x')), JSON.stringify(v)).toBe('AVA-3008')
  })
  it('Cloudflare down or our secret wrong: the booking goes on, and the log says so', async () => {
    for (const v of [new Error('offline'), {}, { success: false, 'error-codes': ['internal-error'] }, { success: false, 'error-codes': ['invalid-input-secret'] }]) {
      const { guard, logs } = setup(on, v)
      expect(await codeOf(guard.visitor('book', 'x'))).toBe('ok')
      expect(logs[0]).toMatchObject({ bot: 'unavailable' })
    }
  })
})

describe('in the guest functions', () => {
  const H = '11111111-1111-4111-8111-111111111111'
  const NOW = { now: () => new Date('2027-01-04T02:30:00Z') } // Monday 08:00 IST
  function world() {
    const rows: BookingRecord[] = []
    const host = async () => ({
      profile: { id: H, handle: 'anita', name: 'Anita', headline: null, time_zone: 'Asia/Kolkata', place: null, role: 'host' as const, created_at: '' },
      eventTypes: [{ id: 'e', host_id: H, slug: 'intro', title: 'Intro', description: null, meeting: 'Google Meet', duration_min: 30, interval_min: null, buffer_before_min: 0, buffer_after_min: 0, min_notice_min: 0, window_days: 60, daily_cap: null, active: true, created_at: '' }],
      weekly: [{ host_id: H, weekday: 1, start_min: 540, end_min: 720 }], overrides: [], bookings: rows,
    })
    const db: Db = {
      hostByHandle: host, hostById: host, bookingById: async (id) => rows.find((r) => r.id === id) ?? null,
      insertBooking: async (r) => { rows.push({ ...r, created_at: '', google_event_id: null, meet_url: null }) },
      updateBooking: async (id, p) => { Object.assign(rows.find((r) => r.id === id)!, p) },
    }
    const calls: string[] = []
    const guard: Guard = {
      visitor: async (k, t) => { calls.push(`visitor:${k}:${t ?? ''}`) },
      booking: async () => { calls.push('booking') }, move: async () => { calls.push('move') },
    }
    return { rows, db, calls, guard }
  }
  const ask = { handle: 'anita', eventSlug: 'intro', start: '2027-01-04T04:30:00Z', guest: { name: 'Ravi', email: 'r@x.io' }, botToken: 'pass' }
  const args = [undefined, undefined] as const

  it('every public call is counted; a guest limit is used only for a time that can be booked', async () => {
    const { db, calls, guard } = world()
    expect(await codeOf(book({ ...ask, start: '2027-01-04T20:00:00Z' }, db, NOW, ...args, undefined, guard))).toMatch(/AVA-300[15]/)
    expect(calls).toEqual(['visitor:book:pass'])
    const r = await book(ask, db, NOW, ...args, undefined, guard)
    await slots({ handle: 'anita', eventSlug: 'intro', from: '2027-01-04T00:00:00Z', to: '2027-01-05T00:00:00Z' }, db, NOW, ...args, guard)
    await manage({ action: 'reschedule', id: r.id, token: r.token, start: '2027-01-04T05:00:00Z' }, db, NOW, ...args, undefined, guard)
    await manage({ action: 'cancel', id: r.id, token: r.token }, db, NOW, ...args, undefined, guard)
    expect(calls.slice(1)).toEqual(['visitor:book:pass', 'booking', 'visitor:slots:', 'visitor:manage:', 'move', 'visitor:manage:'])
  })
  it('a refused booking saves nothing and answers 429 (limit) or 403 (bot check)', async () => {
    const { db, rows } = world()
    const call = (guard: Guard) => jsonEndpoint('book', (b) => book(b, db, NOW, ...args, undefined, guard), () => {})(
      new Request('https://x.supabase.co/functions/v1/book', { method: 'POST', body: JSON.stringify(ask) }))
    const full = await call(setup({ take: async () => 1 }).guard)
    expect([full.status, (await full.json()).error.code]).toEqual([429, 'AVA-3004'])
    const bot = await call(setup({ botSecret: 's' }, { success: false, 'error-codes': ['invalid-input-response'] }).guard)
    expect([bot.status, (await bot.json()).error.code]).toEqual([403, 'AVA-3008'])
    expect(rows).toHaveLength(0)
  })
})
