// Google sign-in tokens made with our own key: what is accepted, what is refused, and how often Google's keys are asked for.
import { expect, it } from 'vitest'
import { googleKeys, googlePerson } from './google-id.ts'

const CLIENT = 'me.apps.googleusercontent.com'
const NOW = 1_800_000_000_000
const SEC = NOW / 1000
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
const person = { aud: CLIENT, iss: 'https://accounts.google.com', exp: SEC + 3600, iat: SEC, email: 'rahul@example.com', email_verified: true, name: ' Rahul ' }

async function google() {
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey)
  const asked = { times: 0, down: false }
  const keys = googleKeys((async () => {
    asked.times++
    return asked.down ? new Response('', { status: 503 }) : new Response(JSON.stringify({ keys: [{ ...jwk, kid: 'k1' }] }), { headers: { 'cache-control': 'public, max-age=20000' } })
  }) as typeof fetch)
  const token = async (o: object = {}, head: object = { alg: 'RS256', kid: 'k1' }) => {
    const text = `${b64(head)}.${b64({ ...person, ...o })}`
    return `${text}.${Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, Buffer.from(text))).toString('base64url')}`
  }
  return { token, asked, check: (t: string, now = NOW, client = CLIENT) => googlePerson(t, client, keys, now) }
}

it('a good sign-in gives the email and a tidy name', async () => {
  const { token, check } = await google()
  expect(await check(await token())).toEqual({ email: 'rahul@example.com', name: 'Rahul' })
  expect((await check(await token({ name: `${'a'.repeat(79)}😀b` })))?.name).toBe('a'.repeat(79))
  expect((await check(await token({ name: 'x\ud83d' })))?.name).toBe('x')
  expect((await check(await token({ name: undefined })))?.name).toBe('')
})
it('refuses a token for another app, from another sender, too old, from the future, or with an unproven email', async () => {
  const { token, check } = await google()
  for (const o of [{ aud: 'other' }, { iss: 'evil' }, { exp: SEC - 1 }, { iat: SEC + 999 }, { email_verified: false }, { email_verified: 'true' }, { email: 1 }]) expect(await check(await token(o)), JSON.stringify(o)).toBeNull()
  expect(await check(await token(), NOW + 3_601_000)).toBeNull() // the same one, an hour later
  expect(await check(await token({ aud: '' }), NOW, '')).toBeNull() // our own client ID missing
})
it('refuses a changed, unsigned or broken token; an unknown key does not make us ask Google each time', async () => {
  const { token, check, asked } = await google()
  const t = await token()
  const [h, , s] = t.split('.')
  for (const bad of [`${t.slice(0, -4)}AAAA`, `${t}.x`, 'a.b.c', 'bnVsbA.bnVsbA.AA', '', `${h}.${b64({ ...person, email: 'host@example.com' })}.${s}`, await token({}, { alg: 'none', kid: 'k1' }), await token({}, { alg: 'RS256', kid: 'zz' }), await token({}, { alg: 'RS256', kid: 'yy' }), `${t}${'a'.repeat(4096)}`]) expect(await check(bad)).toBeNull()
  expect(asked.times).toBe(1)
})
it('throws when Google\'s keys can\'t be read: never "valid", never "refused"', async () => {
  const { token, check, asked } = await google()
  asked.down = true
  await expect(check(await token())).rejects.toThrow()
  asked.down = false
  expect(await check(await token())).not.toBeNull()
  asked.down = true
  await expect(check(await token(), NOW + 20_001_000)).rejects.toThrow() // old keys are not used past their time
})
it('a strange answer from Google does not throw away good keys', async () => {
  let body: unknown = { keys: [{ kid: 'k1', n: 'AQ', e: 'AQAB', kty: 'RSA' }] }
  const keyOf = googleKeys((async () => new Response(JSON.stringify(body))) as typeof fetch)
  expect(await keyOf('k1', NOW)).toBeDefined()
  let later = NOW
  for (body of [{}, null, { keys: [] }]) await expect(keyOf('new', later += 61_000)).rejects.toThrow()
  expect(await keyOf('k1', later)).toBeDefined()
})
