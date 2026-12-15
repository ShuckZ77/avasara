// Abuse protection for the public guest functions: booking limits + Cloudflare Turnstile bot check.
// Pure (Web APIs only), so it is tested in Vitest; _shared/db.ts wires it to the database and the secrets.
// Two rules:
//  - A guest over a limit, or one who fails the bot check, is refused (AVA-3004 / AVA-3008).
//  - OUR trouble (counter table missing, Cloudflare down, wrong secret) never blocks a real booking: we log it and go on.
import { AvasaraError } from './core/model.ts'
import { originAllowed } from './http.ts'

export interface Guard {
  /** Before any real work: limits per visitor address; for `book` also the bot check. */
  visitor(kind: 'slots' | 'book' | 'manage' | 'track', botToken?: string): Promise<void>
  /** Just before saving a booking: limits per guest email and per host. */
  booking(hostId: string, email: string): Promise<void>
  /** Before a guest moves a booking (each move emails people). */
  move(bookingId: string): Promise<void>
}
export const noGuard: Guard = { visitor: async () => {}, booking: async () => {}, move: async () => {} }

const MIN = 60
const HOUR = 3600
const DAY = 86_400
/** [most attempts, seconds]. Address limits are generous on purpose: Indian mobile networks put many
 *  people behind one address. Guest and host limits do the precise work. */
export const LIMITS = {
  slots: [[300, 10 * MIN]],
  book: [[30, HOUR], [100, DAY]],
  manage: [[120, 10 * MIN]],
  track: [[120, 10 * MIN]],
  email: [[8, HOUR], [15, DAY]],
  host: [[60, HOUR], [200, DAY]],
  move: [[6, DAY]],
} as const satisfies Record<string, readonly (readonly [number, number])[]>
type Kind = keyof typeof LIMITS

/** The visitor's address, or null. Only `cf-connecting-ip` is used: Cloudflare (in front of Supabase) sets it and refuses
 *  requests that try to send their own (checked 15 Dec 2026: 403), while `x-forwarded-for` can be faked by anyone.
 *  IPv6: the /64 network, because one device owns that whole range.
 *  https://developers.cloudflare.com/fundamentals/reference/http-headers/#cf-connecting-ip */
export function visitorAddress(headers: Headers): string | null {
  const ip = headers.get('cf-connecting-ip')?.trim().toLowerCase()
  if (!ip) return null
  if (!ip.includes(':')) return ip
  const [head, tail] = ip.split('::')
  const left = head ? head.split(':') : []
  const right = tail ? tail.split(':') : []
  const all = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right]
  return all.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':') + '::/64'
}

/** One inbox, one key: "Asha.K+work@gmail.com" and "ashak@gmail.com" are the same person. */
export function inbox(email: string): string {
  const [user, domain] = email.trim().toLowerCase().split('@')
  const plain = user.split('+')[0] || user
  return /^(gmail|googlemail)\.com$/.test(domain) ? `${plain.replaceAll('.', '')}@gmail.com` : `${plain}@${domain}`
}

/** Keyed hash, so counters never reveal (or let anyone look up) an address or an email. */
export async function keyedHash(secret: string, value: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(value)))
  return Array.from(sig.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('')
}

export interface GuardDeps {
  address: string | null
  hash(value: string): Promise<string>
  /** Counts one attempt per key; 0 = allowed, otherwise the position of the limit reached (SQL take_limits). */
  take(keys: string[], limits: number[], seconds: number[]): Promise<number>
  /** Turnstile secret; empty = bot check off. */
  botSecret?: string
  fetch: typeof fetch
  log(line: Record<string, unknown>): void
}

const tooMany = () => new AvasaraError('AVA-3004', 'Too many attempts. Try again later.')
const notHuman = () => new AvasaraError('AVA-3008', "We couldn't check that you're human. Please try again.")

export function makeGuard(d: GuardDeps): Guard {
  async function count(subjects: [Kind, string][]) {
    let reached = 0
    const rules = subjects.flatMap(([kind, who]) => LIMITS[kind].map(([most, secs]) => ({ kind, who, most, secs })))
    try {
      const keys = await Promise.all(rules.map(async (r) => `${r.kind}:${r.secs}:${await d.hash(`${r.kind}|${r.who}`)}`))
      reached = await d.take(keys, rules.map((r) => r.most), rules.map((r) => r.secs))
    } catch (e) {
      d.log({ limits: 'unavailable', dbCode: (e as { code?: string })?.code })
      return
    }
    if (reached) { d.log({ limited: rules[reached - 1]?.kind }); throw tooMany() }
  }

  /** https://developers.cloudflare.com/turnstile/get-started/server-side-validation/ */
  async function human(token: string | undefined) {
    if (!d.botSecret) return
    if (!token) { d.log({ bot: 'no-token' }); throw notHuman() }
    let r: { success?: boolean; action?: string; hostname?: string; 'error-codes'?: string[] }
    try {
      const res = await d.fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secret: d.botSecret, response: token }), signal: AbortSignal.timeout(5000),
      })
      r = await res.json()
      if (typeof r?.success !== 'boolean') throw new Error('unexpected answer')
    } catch {
      d.log({ bot: 'unavailable' })
      return
    }
    const errors = r['error-codes'] ?? []
    if (!r.success && errors.some((c) => ['internal-error', 'invalid-input-secret', 'missing-input-secret'].includes(c))) {
      d.log({ bot: 'unavailable', errors }) // Cloudflare's trouble or our wrong secret, not the guest's fault
      return
    }
    // A pass made for another site or another form doesn't count here.
    if (!r.success || r.action !== 'book' || !originAllowed(`https://${r.hostname}`)) {
      d.log({ bot: 'refused', errors })
      throw notHuman()
    }
  }

  return {
    async visitor(kind, botToken) {
      if (d.address) await count([[kind, d.address]])
      else d.log({ limits: 'no-address' })
      if (kind === 'book') await human(botToken)
    },
    booking: (hostId, email) => count([['email', inbox(email)], ['host', hostId]]),
    move: (bookingId) => count([['move', bookingId]]),
  }
}
