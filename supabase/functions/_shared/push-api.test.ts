// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { book, type Db } from './booking-api.ts'
import { notifier, pushApi, type PushDeps, type SavedDevice } from './push-api.ts'
import { publicKeyOf, type Device, type VapidKey } from './web-push.ts'

const phone = { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' }
const at = (n: number | string) => `https://fcm.googleapis.com/fcm/send/${n}`
const KEY: VapidKey = { x: 'x'.repeat(43), y: 'y'.repeat(43), d: 'd'.repeat(43) } // shape only; nothing is signed here
type Row = SavedDevice & { host: string; at: number }

function setup(o: { key?: VapidKey | null; missing?: string; answer?: (d: Device) => string } = {}) {
  let rows: Row[] = [], clock = 0
  const sent: string[] = [], log: Record<string, unknown>[] = []
  const gone = () => { if (o.missing) throw { code: o.missing } }
  const deps: PushDeps = {
    userFromJwt: async (jwt) => ({ anita: 'h1', priya: 'h2' })[jwt] ?? null,
    key: () => (o.key === undefined ? KEY : o.key),
    devices: async (h) => { gone(); return rows.filter((r) => r.host === h).sort((a, b) => b.at - a.at) },
    save: async (h, d) => { gone(); rows = [...rows.filter((r) => r.endpoint !== d.endpoint), { ...d, id: `id${++clock}`, host: h, at: clock }] },
    remove: async (h, ids) => { gone(); rows = rows.filter((r) => r.host !== h || !ids.includes(r.id)) },
    send: async (d) => { sent.push(d.endpoint); return (o.answer?.(d) ?? 'sent') as 'sent' },
    log: (l) => log.push(l),
  }
  const ask = (who: string, action: string, endpoint?: unknown, more: object = {}) => pushApi({ action, endpoint, ...(action === 'push-add' ? phone : {}), ...more }, who && `Bearer ${who}`, deps)
  return { deps, ask, sent, log, rows: () => rows }
}
const code = async (p: Promise<unknown>) => { try { await p } catch (e) { return (e as { code?: string }).code } return 'ok' }

describe('a host\'s devices', () => {
  it('needs the host\'s session for every action', async () => {
    const { ask } = setup()
    for (const a of ['push-status', 'push-add', 'push-remove', 'push-test']) {
      expect(await code(ask('', a, at(1)))).toBe('AVA-1001')
      expect(await code(ask('stranger', a, at(1)))).toBe('AVA-1001')
    }
    expect(await code(ask('anita', 'push-else', at(1)))).toBe('AVA-2005')
  })
  it('on, how many others, off again', async () => {
    const { ask, rows } = setup()
    expect(await ask('anita', 'push-status')).toEqual({ key: publicKeyOf(KEY), on: false, others: 0 })
    expect(await ask('anita', 'push-add', at(1))).toEqual({ key: publicKeyOf(KEY), on: true, others: 0 })
    expect(await ask('anita', 'push-add', at(2))).toMatchObject({ on: true, others: 1 })
    expect(await ask('anita', 'push-add', at(2))).toMatchObject({ on: true, others: 1 }) // twice is once
    expect(await ask('anita', 'push-status', at(3))).toMatchObject({ on: false, others: 2 })
    expect(await ask('anita', 'push-remove', at(1))).toMatchObject({ on: false, others: 1 })
    expect(rows().map((r) => r.endpoint)).toEqual([at(2)])
  })
  it('the 11th device removes the oldest, of this host only', async () => {
    const { ask, rows } = setup()
    await ask('priya', 'push-add', at('p'))
    for (let i = 1; i <= 11; i++) await ask('anita', 'push-add', at(i))
    expect(rows().map((r) => r.endpoint)).toEqual([at('p'), ...Array.from({ length: 10 }, (_, i) => at(i + 2))])
  })
  it('another host\'s device can\'t be removed or tested; turning alerts on there moves it', async () => {
    const { ask, rows, sent } = setup()
    await ask('anita', 'push-add', at(1))
    await ask('priya', 'push-remove', at(1))
    expect(rows()).toHaveLength(1)
    expect(await ask('priya', 'push-test', at(1))).toEqual({ sent: false })
    expect(sent).toEqual([])
    expect(await ask('priya', 'push-add', at(1))).toMatchObject({ on: true, others: 0 })
    expect(await ask('anita', 'push-status', at(1))).toMatchObject({ on: false, others: 0 })
  })
  it.each(['PGRST205', '42P01'])('before the SQL is run (%s), or without the secret: not set up, and no error', async (missing) => {
    for (const { ask } of [setup({ missing }), setup({ key: null })]) {
      for (const a of ['push-status', 'push-add', 'push-remove']) expect(await ask('anita', a, at(1))).toEqual({ key: null, on: false, others: 0 })
      expect(await ask('anita', 'push-test', at(1))).toEqual({ sent: false })
    }
  })
  it('other database trouble is not hidden', async () => { await expect(setup({ missing: '57014' }).ask('anita', 'push-status')).rejects.toEqual({ code: '57014' }) })
  it('refuses unknown services, broken keys and odd input; the log has the host name only', async () => {
    const { ask, log, rows } = setup()
    for (const p of [ask('anita', 'push-add', 'https://push.example/secret-part'), ask('anita', 'push-add', at(1), { p256dh: 'B' + 'A'.repeat(86) }), ask('anita', 'push-add', at(1), { p256dh: 'short' }),
      ask('anita', 'push-add', at(1), { auth: 5 }), ask('anita', 'push-add'), ask('anita', 'push-add', at('x'.repeat(1000)))]) {
      await expect(p).rejects.toMatchObject({ code: 'AVA-2005', message: "This browser's alert service isn't supported." })
    }
    expect(rows()).toEqual([])
    expect(log).toEqual([{ push: 'host-refused', host: 'push.example' }])
  })
  it('test: sent to this device; one that is gone is removed', async () => {
    const a = setup({ answer: (d) => (d.endpoint === at(1) ? 'gone' : 'sent') })
    await a.ask('anita', 'push-add', at(1)); await a.ask('anita', 'push-add', at(2))
    expect(await a.ask('anita', 'push-test', at(2))).toEqual({ sent: true })
    expect(await a.ask('anita', 'push-test', at(1))).toEqual({ sent: false })
    expect(a.rows().map((r) => r.endpoint)).toEqual([at(2)])
  })
})

describe('telling the host about a booking', () => {
  const b = { id: 'b1', status: 'confirmed', start: '2027-01-04T05:30:00Z', end: '2027-01-04T06:00:00Z', timeZone: 'Asia/Kolkata', meeting: 'Demo class', guestName: 'Rahul Verma', guestEmail: 'rahul@example.com', guestPhone: null, notes: null, meetUrl: null, source: null, createdAt: '', updatedAt: '' }
  it('sends to all devices, forgets the gone ones, and tries again only where asked', async () => {
    let busy = true
    const s = setup({ answer: (d) => (d.endpoint === at(1) ? 'gone' : d.endpoint === at(2) && busy ? 'retry' : d.endpoint === at(4) ? 'refused' : 'sent') })
    for (let i = 1; i <= 4; i++) await s.ask('anita', 'push-add', at(i))
    const work: (() => Promise<void>)[] = []
    await notifier(s.deps, (w) => work.push(w))('h1', 'new', b)
    expect(s.sent).toEqual([]) // nothing before the answer has gone out
    await expect(work[0]()).rejects.toThrow('push-retry')
    expect(s.sent.sort()).toEqual([1, 2, 3, 4].map(at))
    expect(s.rows().map((r) => r.endpoint)).toEqual([2, 3, 4].map(at))
    expect(s.log).toEqual([{ push: 'refused', count: 1 }])
    busy = false; s.sent.length = 0
    await work[0]()
    expect(s.sent).toEqual([at(2)])
  })
  it('no secret, no table or no device: nothing happens and nothing fails', async () => {
    const work: (() => Promise<void>)[] = []
    await notifier(setup({ key: null }).deps, (w) => work.push(w))('h1', 'new', b)
    expect(work).toHaveLength(0)
    const s = setup({ missing: 'PGRST205' })
    await notifier(s.deps, (w) => work.push(w))('h1', 'new', b)
    await work[0]()
    expect(s.sent).toEqual([])
  })
  it('a guest\'s booking is answered while the push service still hangs', async () => {
    const s = setup(); await s.ask('anita', 'push-add', at(1))
    s.deps.send = () => new Promise(() => {})
    const running: Promise<void>[] = []
    const profile = { id: 'h1', handle: 'anita', name: 'Anita Rao', headline: null, time_zone: 'Asia/Kolkata', place: null, role: 'host', created_at: '' }
    const type = { id: 'e1', host_id: 'h1', slug: 'demo', title: 'Demo class', description: null, duration_min: 30, buffer_before_min: 0, buffer_after_min: 0, min_notice_min: 0, max_days_ahead: 60, max_per_day: null, slot_interval_min: null, meeting: 'Google Meet', active: true, created_at: '' }
    const host = { profile, eventTypes: [type], weekly: [{ host_id: 'h1', weekday: 1, start_min: 540, end_min: 1020 }], overrides: [], bookings: [] } as never
    const db: Db = { hostByHandle: async () => host, hostById: async () => host, bookingById: async () => null, insertBooking: async () => {}, updateBooking: async () => {} }
    const r = await book({ handle: 'anita', eventSlug: 'demo', start: '2027-01-04T05:30:00Z', guest: { name: 'Rahul Verma', email: 'rahul@example.com' } }, db, { now: () => new Date('2027-01-04T03:30:00Z') }, undefined, undefined,
      { forHost: async () => null, notify: notifier(s.deps, (w) => running.push(w())) })
    expect(r.id).toBeTruthy()
    expect(running).toHaveLength(1)
  })
})
