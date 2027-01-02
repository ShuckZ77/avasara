import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetDevice, look, remembered, sendTest, subscribe, type Push } from './push'

const KEY = 'BA1Hxzyi1RUM1b5wjxsn7nGxAszw2u61m164i3MrAIxHF6YK5h4SDYic-dRuU_RCPCfA5aq9ojSwk5Y2EmClBPs'
const bytes = (k: string) => Uint8Array.from(atob(k.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)).buffer
type Sub = { endpoint: string; options: { applicationServerKey: ArrayBuffer }; unsubscribe: () => Promise<boolean>; toJSON: () => object }
let sub: Sub | null
const made = (key: string): Sub => ({ endpoint: 'https://push/1', options: { applicationServerKey: bytes(key) }, unsubscribe: vi.fn(async () => { sub = null; return true }), toJSON: () => ({ endpoint: 'https://push/1', keys: { p256dh: 'p', auth: 'a' } }) })

/** A browser that can show alerts. */
function browser(permission: NotificationPermission = 'default') {
  const reg = { pushManager: { getSubscription: async () => sub, subscribe: vi.fn(async (o: { applicationServerKey: string }) => (sub = made(o.applicationServerKey))) } }
  const sw = { getRegistration: async () => reg, register: vi.fn(async () => reg), ready: Promise.resolve(reg) }
  vi.stubGlobal('PushManager', class {}); vi.stubGlobal('Notification', { permission })
  Object.defineProperty(navigator, 'serviceWorker', { value: sw, configurable: true })
  return { reg, sw }
}
const server = (o: { key?: string | null; on?: boolean; others?: number } = {}) => {
  const s = { key: o.key === undefined ? KEY : o.key, on: o.on ?? false, others: o.others ?? 0 }
  return { status: vi.fn(async () => s), add: vi.fn(async () => ({ ...s, on: true })), remove: vi.fn(async () => s), test: vi.fn(async () => true) } satisfies Push
}
beforeEach(() => { sub = null })
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); localStorage.clear(); delete (navigator as { serviceWorker?: unknown }).serviceWorker })

describe('how things stand on this device', () => {
  it('not set up on the server: nothing to show', async () => { browser(); expect(await look(server({ key: null }))).toBeNull(); expect(remembered()).toBeNull() })
  it('off, on, blocked', async () => {
    browser()
    expect(await look(server({ others: 2 }))).toEqual({ view: 'off', key: KEY, others: 2 })
    sub = made(KEY)
    const s = server({ on: true })
    expect((await look(s))?.view).toBe('on')
    expect(s.status).toHaveBeenCalledWith('https://push/1')
    browser('denied')
    expect((await look(server()))?.view).toBe('blocked')
  })
  it('stopped: the server lost this device, or the browser dropped the subscription', async () => {
    browser('granted')
    sub = made(KEY)
    expect((await look(server({ on: false })))?.view).toBe('stopped')
    sub = null
    localStorage.setItem('avasara-alerts', 'on')
    expect((await look(server()))?.view).toBe('stopped')
  })
  it('a new key on the server: the old subscription is given up, and it says so, also after a reload', async () => {
    browser('granted')
    sub = made(KEY.replace('BA1H', 'BA1J'))
    const old = sub
    const s = server({ on: true })
    expect((await look(s))?.view).toBe('stopped')
    expect(s.remove).toHaveBeenCalledWith('https://push/1') // or it would count as another device
    expect(old.unsubscribe).toHaveBeenCalled()
    expect((await look(server()))?.view).toBe('stopped')
  })
  it('a browser without alerts: iPhones get the Home Screen steps, others don\'t', async () => {
    expect((await look(server()))?.view).toBe('unsupported')
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')
    expect((await look(server()))?.view).toBe('iphone')
    Object.defineProperty(navigator, 'standalone', { value: true, configurable: true }) // already opened from the Home Screen, iOS too old
    expect((await look(server()))?.view).toBe('unsupported')
    delete (navigator as { standalone?: boolean }).standalone
  })
})

describe('on and off', () => {
  it('on: the worker, the address, the account; a subscription with an old key is replaced', async () => {
    const { reg, sw } = browser('granted')
    sub = made(KEY.replace('BA1H', 'BA1J'))
    const s = server()
    await subscribe(s, KEY)
    expect(s.remove).toHaveBeenCalledTimes(1)
    expect(sw.register).toHaveBeenCalledWith(expect.stringMatching(/sw\.js$/))
    expect(reg.pushManager.subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: KEY })
    expect(s.add).toHaveBeenCalledWith({ endpoint: 'https://push/1', keys: { p256dh: 'p', auth: 'a' } })
    expect(await sendTest(s)).toBe(true)
  })
  it('refused by the server: not left half on', async () => {
    browser('granted')
    await expect(subscribe({ ...server(), add: async () => { throw new Error('no') } }, KEY)).rejects.toThrow('no')
    expect(sub).toBeNull()
  })
  it('sign-out or off: told to the server, then given up here', async () => {
    browser('granted'); sub = made(KEY); localStorage.setItem('avasara-alerts', 'on')
    const s = server()
    await forgetDevice(s)
    expect(s.remove).toHaveBeenCalledWith('https://push/1')
    expect(sub).toBeNull()
    expect(remembered()).toBe('off')
  })
  it('offline, or a server that never answers: still given up here, within about 2 seconds', async () => {
    vi.useFakeTimers()
    try {
      for (const remove of [async () => { throw new Error('offline') }, () => new Promise<never>(() => {})]) {
        browser('granted'); sub = made(KEY)
        const done = forgetDevice({ ...server(), remove })
        await vi.advanceTimersByTimeAsync(2_000)
        await done
        expect(sub).toBeNull()
      }
    } finally { vi.useRealTimers() }
  })
  it('the demo, and browsers without alerts: nothing to do', async () => { await forgetDevice(undefined); await forgetDevice(server()) })
})
