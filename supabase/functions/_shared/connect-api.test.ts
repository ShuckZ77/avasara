import { describe, expect, it } from 'vitest'
import { googleCalendar, type ConnectDeps } from './connect-api.ts'
import { decrypt, importKey } from './crypto.ts'
import { CALENDAR_SCOPES } from './google.ts'

const idToken = (o: object) => `x.${btoa(JSON.stringify(o)).replace(/=+$/, '')}.y`
async function setup(tokenReply: Record<string, unknown>) {
  const key = await importKey(btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))))
  const store = new Map<string, string>()
  const saved: Record<string, unknown>[] = []
  const googleCalls: string[] = []
  const deps: ConnectDeps = {
    key,
    google: { clientId: 'cid', clientSecret: 'sec', fetch: (async (u: RequestInfo | URL) => {
      googleCalls.push(new URL(String(u)).pathname)
      return new Response(JSON.stringify(tokenReply), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }) as typeof fetch },
    userFromJwt: async (jwt) => (jwt === 'good-session' ? 'host-1' : null),
    saveToken: async (row) => { saved.push(row); store.set(row.host_id, row.enc_refresh) },
    loadToken: async (h) => store.get(h) ?? null,
    deleteToken: async (h) => void store.delete(h),
    decrypt: (v) => decrypt(key, v),
  }
  return { deps, store, saved, googleCalls, key }
}
const code = async (p: Promise<unknown>) => { try { await p } catch (e) { return (e as { code?: string }).code } return 'ok' }

describe('connect Google Calendar (server)', () => {
  it('stores ONLY the encrypted refresh token, for the signed-in host', async () => {
    const { deps, saved, key } = await setup({ access_token: 'at', refresh_token: '1//rt', scope: ['openid', ...CALENDAR_SCOPES].join(' '), id_token: idToken({ email: 'anita@gmail.com' }) })
    expect(await googleCalendar({ action: 'connect', code: '4/abcdefghij' }, 'Bearer good-session', deps)).toEqual({ connected: true, email: 'anita@gmail.com' })
    expect(saved[0]).toMatchObject({ host_id: 'host-1', google_email: 'anita@gmail.com' })
    expect(JSON.stringify(saved)).not.toContain('1//rt')
    expect(await decrypt(key, String(saved[0].enc_refresh))).toBe('1//rt')
  })
  it('refuses: no session, a bad code, a missing permission (box unticked), no refresh token', async () => {
    const full = { access_token: 'at', refresh_token: 'r', scope: CALENDAR_SCOPES.join(' ') }
    expect(await code(googleCalendar({ action: 'connect', code: '4/abcdefghij' }, null, (await setup(full)).deps))).toBe('AVA-1001')
    expect(await code(googleCalendar({ action: 'connect', code: '4/abcdefghij' }, 'Bearer stolen', (await setup(full)).deps))).toBe('AVA-1001')
    expect(await code(googleCalendar({ action: 'connect', code: 'x' }, 'Bearer good-session', (await setup(full)).deps))).toBe('AVA-2005')
    expect(await code(googleCalendar({ action: 'connect', code: '4/abcdefghij' }, 'Bearer good-session', (await setup({ ...full, scope: CALENDAR_SCOPES[0] })).deps))).toBe('AVA-1004')
    expect(await code(googleCalendar({ action: 'connect', code: '4/abcdefghij' }, 'Bearer good-session', (await setup({ access_token: 'at', scope: CALENDAR_SCOPES.join(' ') })).deps))).toBe('AVA-1002')
  })
  it('disconnect revokes at Google and deletes our copy', async () => {
    const { deps, store, googleCalls } = await setup({ access_token: 'at', refresh_token: '1//rt', scope: CALENDAR_SCOPES.join(' ') })
    await googleCalendar({ action: 'connect', code: '4/abcdefghij' }, 'Bearer good-session', deps)
    expect(await googleCalendar({ action: 'disconnect' }, 'Bearer good-session', deps)).toEqual({ connected: false })
    expect(store.size).toBe(0)
    expect(googleCalls).toContain('/revoke')
  })
})
