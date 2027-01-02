// Is this really a Google sign-in, made for us, just now? Checks a Google ID token with WebCrypto, no library.
// https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
export interface GooglePerson { email: string; name: string }
interface Key { kid: string; n: string; e: string; kty: string }
export const GOOGLE_KEYS = 'https://www.googleapis.com/oauth2/v3/certs'
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const json = (s: string) => JSON.parse(new TextDecoder().decode(unb64u(s))) as Record<string, unknown>

/** Google's public keys, kept as long as Google says. A key we don't know is asked for again, at most once a minute. */
export function googleKeys(f: typeof fetch) {
  let keys: Key[] = [], until = 0, asked = 0
  return async (kid: string, now: number): Promise<Key | undefined> => {
    const known = now < until ? keys.find((k) => k.kid === kid) : undefined
    if (known || (now < until && now - asked < 60_000)) return known
    asked = now
    const res = await f(GOOGLE_KEYS, { signal: AbortSignal.timeout(5_000) })
    if (!res.ok) throw new Error('google keys')
    const got = ((await res.json()) as { keys?: Key[] } | null)?.keys
    if (!Array.isArray(got) || !got.length) throw new Error('google keys') // what we have stays
    keys = got
    until = now + Math.min(86_400, Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') ?? '')?.[1] ?? 3600)) * 1000
    return keys.find((k) => k.kid === kid)
  }
}

/** At most 80, the longest name a booking may have. Cut by whole characters, so an emoji is never left in half. */
// eslint-disable-next-line no-control-regex
function shortName(name: string): string {
  let out = ''
  for (const c of name.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\p{Surrogate}/gu, '').trim()) { if (out.length + c.length > 80) break; out += c }
  return out.trim()
}

/** Null: not valid, for someone else, or too old. Throws only when Google's keys can't be read (ask the guest to try again). */
export async function googlePerson(token: string, clientId: string, keyOf: ReturnType<typeof googleKeys>, now = Date.now()): Promise<GooglePerson | null> {
  const [h, p, s, extra] = token.split('.')
  if (!clientId || !s || extra !== undefined || token.length > 4096) return null
  let head: Record<string, unknown>, body: Record<string, unknown>, sig: Uint8Array
  try { head = json(h); body = json(p); sig = unb64u(s) } catch { return null }
  if (!head || !body || head.alg !== 'RS256' || typeof head.kid !== 'string') return null
  const k = await keyOf(head.kid, now)
  if (!k) return null
  const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: k.n, e: k.e }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])
  if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sig as BufferSource, new TextEncoder().encode(`${h}.${p}`))) return null
  const sec = now / 1000
  if (body.aud !== clientId || !['accounts.google.com', 'https://accounts.google.com'].includes(body.iss as string)) return null
  if (typeof body.exp !== 'number' || body.exp < sec || typeof body.iat !== 'number' || body.iat > sec + 300) return null
  if (body.email_verified !== true || typeof body.email !== 'string') return null
  return { email: body.email, name: typeof body.name === 'string' ? shortName(body.name) : '' }
}
