// Web Push without a library: who we are (VAPID, RFC 8292) and the encrypted message (RFC 8291 over aes128gcm, RFC 8188).
// WebCrypto only, so it runs in Deno and in Vitest. https://www.rfc-editor.org/rfc/rfc8291 · https://www.rfc-editor.org/rfc/rfc8292
const enc = new TextEncoder()
const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const join = (...parts: Uint8Array[]) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length } return out }
const P256 = { name: 'ECDH', namedCurve: 'P-256' } as const

export interface Device { endpoint: string; p256dh: string; auth: string }
export interface VapidKey { x: string; y: string; d: string }

/** The secret VAPID_KEY: {"x","y","d"} of a P-256 key (scripts/make-push-key.mjs). Null when missing or malformed. */
export function readVapidKey(secret: string | undefined): VapidKey | null {
  try {
    const k = JSON.parse(secret ?? '') as VapidKey
    return [k.x, k.y, k.d].every((v) => typeof v === 'string' && /^[A-Za-z0-9_-]{43}$/.test(v)) ? { x: k.x, y: k.y, d: k.d } : null
  } catch { return null }
}
/** The public half, as the browser wants it (applicationServerKey). Not a secret. */
export const publicKeyOf = (k: VapidKey) => b64u(join(new Uint8Array([4]), unb64u(k.x), unb64u(k.y)))

/** Only the browsers' own push services: our server must never be pointed anywhere else. */
export function pushHostAllowed(endpoint: string): boolean {
  try {
    const u = new URL(endpoint)
    return u.protocol === 'https:' && !u.port && !u.username && !u.password
      && (u.hostname === 'fcm.googleapis.com' || ['.push.services.mozilla.com', '.push.apple.com', '.notify.windows.com'].some((h) => u.hostname.endsWith(h)))
  } catch { return false }
}

/** Is this a real key? A device with a broken one would fail for ever without being removed, so push-add asks first. */
export async function usableKey(p256dh: string): Promise<boolean> {
  try { await crypto.subtle.importKey('raw', unb64u(p256dh) as BufferSource, P256, false, []); return true } catch { return false }
}

async function hkdf(ikm: Uint8Array, salt: Uint8Array, info: Uint8Array, bytes: number) {
  const key = await crypto.subtle.importKey('raw', ikm as BufferSource, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: salt as BufferSource, info: info as BufferSource }, key, bytes * 8))
}

/** One encrypted record. `fixed`: salt and sender key from the RFC's example, for the test only. */
export async function encryptPush(text: string, d: Pick<Device, 'p256dh' | 'auth'>, fixed?: { salt: Uint8Array; keys: CryptoKeyPair }): Promise<Uint8Array> {
  const salt = fixed?.salt ?? crypto.getRandomValues(new Uint8Array(16))
  const mine = fixed?.keys ?? await crypto.subtle.generateKey(P256, true, ['deriveBits']) as CryptoKeyPair
  const minePub = new Uint8Array(await crypto.subtle.exportKey('raw', mine.publicKey))
  const theirs = unb64u(d.p256dh)
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs as BufferSource, P256, false, []) }, mine.privateKey, 256))
  const ikm = await hkdf(shared, unb64u(d.auth), join(enc.encode('WebPush: info\0'), theirs, minePub), 32)
  const cek = await hkdf(ikm, salt, enc.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(ikm, salt, enc.encode('Content-Encoding: nonce\0'), 12)
  const aes = await crypto.subtle.importKey('raw', cek as BufferSource, 'AES-GCM', false, ['encrypt'])
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce as BufferSource }, aes, join(enc.encode(text), new Uint8Array([2])) as BufferSource))
  return join(salt, new Uint8Array([0, 0, 16, 0, minePub.length]), minePub, body) // record size 4096, then the key's length
}

/** "vapid t=..., k=...": a token for this push service only, good for 12 hours (the RFC allows 24). */
export async function vapidHeader(endpoint: string, k: VapidKey, site: string, now: number): Promise<string> {
  const part = (o: unknown) => b64u(enc.encode(JSON.stringify(o)))
  const text = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: site })}`
  const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', ...k }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  return `vapid t=${text}.${b64u(new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(text))))}, k=${publicKeyOf(k)}`
}

/** 'gone': the device is no longer there (404/410), delete it. 'retry': try once more later. 'refused': our key or message. */
export async function sendPush(d: Device, text: string, k: VapidKey, site: string, f: typeof fetch, now = Date.now()): Promise<'sent' | 'gone' | 'retry' | 'refused'> {
  if (!pushHostAllowed(d.endpoint)) return 'gone'
  try {
    const res = await f(d.endpoint, {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(5_000), body: await encryptPush(text, d) as BodyInit,
      headers: { Authorization: await vapidHeader(d.endpoint, k, site, now), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'high' },
    })
    await res.body?.cancel()
    return res.status === 404 || res.status === 410 ? 'gone' : res.status === 429 || res.status >= 500 ? 'retry' : res.ok ? 'sent' : 'refused'
  } catch { return 'retry' }
}
