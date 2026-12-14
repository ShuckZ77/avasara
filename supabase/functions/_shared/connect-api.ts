// Connect / disconnect a host's Google Calendar (server side of the "Connect Google Calendar" popup).
// The browser sends Google's one-time code plus the host's own Supabase session token; we exchange the code with the
// client secret (server only), check the granted scopes, encrypt the refresh token and store it (service role).
import { AvasaraError } from './core/model.ts'
import { encrypt } from './crypto.ts'
import { CALENDAR_SCOPES, exchangeCode, revoke, type GoogleDeps } from './google.ts'

export interface ConnectDeps {
  google: GoogleDeps
  key: CryptoKey
  /** The signed-in host's id from their Supabase session token, or null if it isn't valid. */
  userFromJwt(jwt: string): Promise<string | null>
  saveToken(row: { host_id: string; enc_refresh: string; scopes: string; google_email: string | null }): Promise<void>
  loadToken(hostId: string): Promise<string | null>
  deleteToken(hostId: string): Promise<void>
  decrypt(value: string): Promise<string>
}

const MESSAGES: Record<string, string> = {
  'AVA-1001': 'Please sign in again.',
  'AVA-1002': 'Reconnect Google to continue.',
  'AVA-1004': 'Avasara needs calendar access. Reconnect Google and tick both boxes.',
  'AVA-2005': 'Check the details and try again.',
}
const fail = (code: string): never => { throw new AvasaraError(code, MESSAGES[code]) }

async function hostFrom(authHeader: string | null, deps: ConnectDeps): Promise<string> {
  const jwt = /^Bearer (.+)$/.exec(authHeader ?? '')?.[1]
  return (jwt && (await deps.userFromJwt(jwt))) || fail('AVA-1001')
}

/** POST google-calendar { action: 'connect', code } | { action: 'disconnect' } (with the host's session token). */
export async function googleCalendar(input: unknown, authHeader: string | null, deps: ConnectDeps): Promise<{ connected: boolean; email?: string | null }> {
  const body = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const hostId = await hostFrom(authHeader, deps)

  if (body.action === 'disconnect') {
    const enc = await deps.loadToken(hostId)
    if (enc) {
      // Tell Google to forget the grant too (best effort), then delete our copy.
      try { await revoke(deps.google, await deps.decrypt(enc)) } catch { /* already gone at Google */ }
      await deps.deleteToken(hostId)
    }
    return { connected: false }
  }

  if (body.action !== 'connect' || typeof body.code !== 'string' || body.code.length < 10 || body.code.length > 512) return fail('AVA-2005')
  const t = await exchangeCode(deps.google, body.code)
  if (!CALENDAR_SCOPES.every((s) => t.scopes.includes(s))) return fail('AVA-1004') // a box was unticked
  // Google returns a refresh token only on first consent; the popup asks again when needed.
  if (!t.refreshToken) return fail('AVA-1002')
  await deps.saveToken({ host_id: hostId, enc_refresh: await encrypt(deps.key, t.refreshToken), scopes: t.scopes.join(' '), google_email: t.email })
  return { connected: true, email: t.email }
}
