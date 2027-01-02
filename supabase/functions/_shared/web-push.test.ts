// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { alertFor } from './push-alert.ts'
import { encryptPush, publicKeyOf, pushHostAllowed, readVapidKey, sendPush, usableKey, vapidHeader, type VapidKey } from './web-push.ts'

const un = (s: string) => new Uint8Array(Buffer.from(s, 'base64url'))
// The receiving browser of RFC 8291, section 5. https://www.rfc-editor.org/rfc/rfc8291#section-5
const phone = { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' }
/** A throwaway key, made here and forgotten: never a real one in the repo. */
const newKey = async () => readVapidKey(JSON.stringify(await crypto.subtle.exportKey('jwk', (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])).privateKey)))!

describe('the encrypted message', () => {
  it('equals the example of RFC 8291 byte for byte', async () => {
    const C = { name: 'ECDH', namedCurve: 'P-256' }
    const p = un('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8')
    const jwk = { kty: 'EC', crv: 'P-256', x: Buffer.from(p.slice(1, 33)).toString('base64url'), y: Buffer.from(p.slice(33)).toString('base64url') }
    const keys = {
      publicKey: await crypto.subtle.importKey('jwk', jwk, C, true, []),
      privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, C, true, ['deriveBits']),
    }
    const out = await encryptPush('When I grow up, I want to be a watermelon', phone, { salt: un('DGv6ra1nlYgDCS1FRnbzlw'), keys })
    expect(Buffer.from(out).toString('base64url')).toBe('DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN')
  })
  it('a key that is not a real point is refused', async () => {
    expect(await usableKey(phone.p256dh)).toBe(true)
    expect(await usableKey('B' + 'A'.repeat(86))).toBe(false)
  })
})

describe('who we are (VAPID, RFC 8292)', () => {
  it('the public half is written like the example, and a missing or broken secret is no key', () => {
    expect(publicKeyOf({ x: 'DUfHPKLVFQzVvnCPGyfucbECzPDa7rWbXriLcysAjEc', y: 'F6YK5h4SDYic-dRuU_RCPCfA5aq9ojSwk5Y2EmClBPs', d: '' }))
      .toBe('BA1Hxzyi1RUM1b5wjxsn7nGxAszw2u61m164i3MrAIxHF6YK5h4SDYic-dRuU_RCPCfA5aq9ojSwk5Y2EmClBPs')
    for (const s of [undefined, '', 'abc', '{}', '{"x":"1","y":"2","d":"3"}', 'null']) expect(readVapidKey(s)).toBeNull()
  })
  it('the signature fits the key, and the token is for one push service and 12 hours', async () => {
    const k = await newKey(), now = Date.UTC(2027, 0, 4)
    const [, token, key] = /^vapid t=(.+), k=(.+)$/.exec(await vapidHeader('https://fcm.googleapis.com/fcm/send/abc', k, 'https://bookavasara.pages.dev', now))!
    const [head, claims, sig] = token.split('.')
    const pub = await crypto.subtle.importKey('raw', un(key), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, un(sig), new TextEncoder().encode(`${head}.${claims}`))).toBe(true)
    expect(JSON.parse(Buffer.from(claims, 'base64url').toString())).toEqual({ aud: 'https://fcm.googleapis.com', exp: now / 1000 + 12 * 3600, sub: 'https://bookavasara.pages.dev' })
  })
})

it.each([
  ['https://fcm.googleapis.com/x', true], ['https://web.push.apple.com/x', true], ['https://updates.push.services.mozilla.com/wpush/v2/x', true],
  ['https://wns2-pn1p.notify.windows.com/w/?token=x', true],
  ['http://fcm.googleapis.com/x', false], ['https://fcm.googleapis.com.evil.io/', false], ['https://fcm.googleapis.com:8443/', false],
  ['https://a@fcm.googleapis.com/', false], ['https://169.254.169.254/', false], ['https://push.apple.com.evil/', false], ['https://evilpush.apple.com/', false], ['nonsense', false],
])('only the browsers\' own push services: %s is %s', (url, ok) => expect(pushHostAllowed(url)).toBe(ok))

describe('sending', () => {
  const device = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', ...phone }
  it.each([[201, 'sent'], [404, 'gone'], [410, 'gone'], [429, 'retry'], [500, 'retry'], [403, 'refused'], [302, 'refused']])('answer %i means %s', async (status, what) => {
    expect(await sendPush(device, '{}', await newKey(), 'https://x.dev', async () => new Response('', { status }))).toBe(what)
  })
  it('no answer in time: try again; a redirect is never followed; a strange address is never called', async () => {
    const k = await newKey(), seen: RequestInit[] = []
    expect(await sendPush(device, '{}', k, 'https://x.dev', async (_u, i) => { seen.push(i!); throw new DOMException('slow', 'TimeoutError') })).toBe('retry')
    expect(seen[0]).toMatchObject({ method: 'POST', redirect: 'manual', headers: { 'Content-Encoding': 'aes128gcm', TTL: '86400' } })
    expect(seen[0].signal).toBeInstanceOf(AbortSignal)
    expect(await sendPush({ ...device, endpoint: 'https://evil.example/x' }, '{}', k, 'https://x.dev', async () => { throw new Error('called') })).toBe('gone')
  })
})

describe('what the phone shows', () => {
  // A whole sheet row, as book() passes it: the private parts must not come along.
  const b = { id: 'b1', start: '2027-01-04T05:30:00Z', timeZone: 'Asia/Kolkata', meeting: 'Demo class', guestName: 'Rahul Verma', guestEmail: 'rahul@example.com', guestPhone: '+91 98765 43210', notes: 'Algebra help', answers: 'Grade 9' }
  it('name, meeting and the host\'s time; the tap opens that booking', () => {
    const a = alertFor('new', b)
    expect(a).toMatchObject({ title: 'New booking', url: '/app/bookings?b=b1', tag: 'b1' })
    expect(a.body).toBe('Rahul Verma, Demo class, Mon 4 Jan, 11:00 AM')
    expect(alertFor('moved', b)).toMatchObject({ title: 'Booking moved', body: 'Rahul Verma, Demo class, now Mon 4 Jan, 11:00 AM' })
    expect(alertFor('cancelled', b).title).toBe('Booking cancelled')
  })
  it('no phone, email, note or answer: lock screens are public', () => {
    for (const kind of ['new', 'moved', 'cancelled'] as const) expect(JSON.stringify(alertFor(kind, b))).not.toMatch(/rahul@|98765|Algebra|Grade/)
  })
})
