// The devices that get a host's booking alerts (push_devices, migration 0015), and sending to them. Pure: db.ts gives it
// the database and the network. Before the SQL or without the VAPID_KEY secret it answers "not set up" and sends nothing.
import type { Sheets } from './booking-api.ts'
import { AvasaraError } from './core/model.ts'
import { alertFor } from './push-alert.ts'
import { publicKeyOf, pushHostAllowed, usableKey, type Device, type sendPush, type VapidKey } from './web-push.ts'

export type SavedDevice = Device & { id: string }
export interface PushDeps {
  userFromJwt(jwt: string): Promise<string | null>
  key(): VapidKey | null
  /** This host's devices, newest first. */
  devices(hostId: string): Promise<SavedDevice[]>
  /** Saved once per address: a shared phone belongs to the last host who turned alerts on there. */
  save(hostId: string, device: Device): Promise<void>
  remove(hostId: string, ids: string[]): Promise<void>
  send(device: Device, text: string, key: VapidKey): ReturnType<typeof sendPush>
  log: (line: Record<string, unknown>) => void
}
export interface PushStatus {
  /** Public key for the browser. Null: alerts are not set up (secret or table missing). */
  key: string | null
  /** Is THIS device saved for this host? */
  on: boolean
  /** How many other devices. */
  others: number
}

const MAX_DEVICES = 10
const NOT_SET_UP: PushStatus = { key: null, on: false, others: 0 }
/** The table isn't there yet. https://docs.postgrest.org/en/stable/references/errors.html */
const noTable = (e: unknown) => ['PGRST205', '42P01'].includes((e as { code?: string } | null)?.code ?? '')
const fail = (code: string, message: string): never => { throw new AvasaraError(code, message) }

/** POST host-actions { action: 'push-status' | 'push-add' | 'push-remove' | 'push-test', endpoint, p256dh, auth } */
export async function pushApi(input: unknown, authHeader: string | null, d: PushDeps): Promise<PushStatus | { sent: boolean }> {
  const b = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const jwt = /^Bearer (.+)$/.exec(authHeader ?? '')?.[1]
  const hostId = (jwt && (await d.userFromJwt(jwt))) || fail('AVA-1001', 'Please sign in again.')
  const endpoint = typeof b.endpoint === 'string' ? b.endpoint : ''
  const key = d.key()
  const mine = async () => (await d.devices(hostId)).find((x) => x.endpoint === endpoint)
  try {
    switch (b.action) {
      case 'push-status': break
      case 'push-remove': {
        const device = await mine()
        if (device) await d.remove(hostId, [device.id])
        break
      }
      case 'push-add': {
        if (!key) break
        const device = await checked(endpoint, b, d.log)
        await d.save(hostId, device)
        const old = (await d.devices(hostId)).slice(MAX_DEVICES)
        if (old.length) await d.remove(hostId, old.map((x) => x.id))
        break
      }
      case 'push-test': {
        const device = key && (await mine())
        if (!device) return { sent: false }
        const r = await d.send(device, JSON.stringify({ title: 'Alerts are on', body: 'New, moved and cancelled bookings show up here.', url: '/app/bookings', tag: 'test' }), key)
        if (r === 'gone') await d.remove(hostId, [device.id])
        return { sent: r === 'sent' }
      }
      default: fail('AVA-2005', 'Check the details and try again.')
    }
    if (!key) return NOT_SET_UP
    const all = await d.devices(hostId), on = all.some((x) => x.endpoint === endpoint)
    return { key: publicKeyOf(key), on, others: all.length - (on ? 1 : 0) }
  } catch (e) {
    if (!noTable(e)) throw e
    return b.action === 'push-test' ? { sent: false } : NOT_SET_UP
  }
}

/** The same shapes as the table's checks, a push service we know, and a key that can really be used. */
async function checked(endpoint: string, b: Record<string, unknown>, log: PushDeps['log']): Promise<Device> {
  const { p256dh, auth } = b
  const shape = /^https:\/\/[^\s<>"]+$/.test(endpoint) && endpoint.length <= 1000
    && typeof p256dh === 'string' && /^[A-Za-z0-9_-]{87}$/.test(p256dh) && typeof auth === 'string' && /^[A-Za-z0-9_-]{22}$/.test(auth)
  const known = shape && pushHostAllowed(endpoint)
  // The host name only, so a new real service can be added. The full address is a key to that phone.
  if (shape && !known && URL.canParse(endpoint)) log({ push: 'host-refused', host: new URL(endpoint).hostname.slice(0, 100) })
  if (!known || !(await usableKey(p256dh as string))) return fail('AVA-2005', "This browser's alert service isn't supported.")
  return { endpoint, p256dh: p256dh as string, auth: auth as string }
}

/** The `notify` of Sheets. `later` runs the work after the answer has gone out, and once more when it throws: then only
 *  for the devices whose push service asked for another try. */
export function notifier(d: Omit<PushDeps, 'userFromJwt' | 'save'>, later: (work: () => Promise<void>) => void): NonNullable<Sheets['notify']> {
  return async (hostId, kind, b) => {
    const key = d.key()
    if (!key) return
    const text = JSON.stringify(alertFor(kind, b))
    let left: SavedDevice[] | undefined
    later(async () => {
      try { left ??= await d.devices(hostId) } catch (e) { if (noTable(e)) return; throw e }
      const done = await Promise.all(left.map(async (x) => ({ x, r: await d.send(x, text, key) })))
      const gone = done.filter((y) => y.r === 'gone').map((y) => y.x.id)
      left = done.filter((y) => y.r === 'retry').map((y) => y.x)
      if (gone.length) await d.remove(hostId, gone)
      const refused = done.filter((y) => y.r === 'refused').length
      if (refused) d.log({ push: 'refused', count: refused }) // our key or message, not the phone
      if (left.length) throw new Error('push-retry')
    })
  }
}
