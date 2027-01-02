// Booking alerts on this device: what the browser can do, and turning them on and off. Loaded only by the host's pages;
// guests never get the service worker. https://developer.mozilla.org/docs/Web/API/Push_API
import type { DataStore } from '@/data/store'
import { recall, remember } from './device-memory'

export type Push = NonNullable<DataStore['push']>
export type AlertsView = 'off' | 'on' | 'blocked' | 'iphone' | 'unsupported' | 'stopped'
export interface Alerts { view: AlertsView; key: string | null; others: number }

/** 'on' or 'off' once this device knows that alerts exist here; null before that. */
const MEMORY = 'avasara-alerts'
export const remembered = () => recall(MEMORY)

const canPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
/** iPhones and iPads allow alerts only for a web app on the Home Screen. iPads call themselves Macs, with a touch screen.
 *  https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/ */
const inIphoneBrowser = () => (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1))
  && !(navigator as { standalone?: boolean }).standalone

const subscription = async () => (await (await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL))?.pushManager.getSubscription()) ?? null
/** The key a subscription was made with, written like the server's. Undefined: this browser doesn't say. */
function keyOf(sub: PushSubscription) {
  const raw = sub.options?.applicationServerKey
  return raw ? btoa(String.fromCharCode(...new Uint8Array(raw))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : undefined
}
const atMost = (p: Promise<unknown>, ms: number) => Promise.race([p.catch(() => {}), new Promise((r) => setTimeout(r, ms))])
/** Our server first, or the old address would go on counting as another device. */
async function giveUp(push: Push, sub: PushSubscription) {
  await atMost(push.remove(sub.endpoint), 2_000)
  await sub.unsubscribe()
}
const otherKey = (sub: PushSubscription, key: string) => { const k = keyOf(sub); return !!k && k !== key }

/** How things stand on this device. Null: alerts are not set up on the server, so nothing is shown. */
export async function look(push: Push): Promise<Alerts | null> {
  const sub = canPush() ? await subscription() : null
  const { key, on, others } = await push.status(sub?.endpoint)
  if (!key) { remember(MEMORY, null); return null }
  const is = (view: AlertsView) => ({ view, key, others })
  if (!canPush()) return is(inIphoneBrowser() ? 'iphone' : 'unsupported')
  if (Notification.permission === 'denied') return is('blocked')
  if (sub && otherKey(sub, key)) { await giveUp(push, sub); remember(MEMORY, 'on'); return is('stopped') } // the owner made a new key
  if (sub && on) { remember(MEMORY, 'on'); return is('on') }
  // The browser dropped it, or the server no longer has it.
  if (sub || remembered() === 'on') return is('stopped')
  remember(MEMORY, 'off')
  return is('off')
}

/** After the host allowed it: an address for this device from the browser's push service, saved with their account. */
export async function subscribe(push: Push, key: string): Promise<{ others: number }> {
  await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)
  const { pushManager } = await navigator.serviceWorker.ready
  const old = await pushManager.getSubscription()
  if (old && otherKey(old, key)) await giveUp(push, old)
  const sub = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  try {
    const s = await push.add(sub.toJSON())
    remember(MEMORY, 'on')
    return s
  } catch (e) {
    await sub.unsubscribe().catch(() => {}) // not half on
    throw e
  }
}

/** A test alert to this device. */
export async function sendTest(push: Push): Promise<boolean> {
  const sub = await subscription()
  return !!sub && push.test(sub.endpoint)
}

/** No more alerts here: when turned off, and on sign-out (a shared phone would go on showing guests' names). Never fails and
 *  never keeps anyone waiting: if our server can't be told now, it finds the device gone at the next alert. */
export async function forgetDevice(push: Push | undefined): Promise<void> {
  if (!push || !canPush()) return
  if (remembered()) remember(MEMORY, 'off')
  await atMost((async () => {
    const sub = await subscription()
    if (sub) await giveUp(push, sub)
  })(), 4_000)
}
