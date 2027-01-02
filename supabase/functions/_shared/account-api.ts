// "Delete my account" (Profile). Who is deleted comes only from the verified session, never from the request.
// How it works, and why meetings must be over first: docs/modules/auth-and-tokens.md
import { notOverMessage } from './core/account.ts'
import { AvasaraError } from './core/model.ts'

export interface AccountDeps {
  /** The signed-in person's id; 'deleted' when the session is real but its account is already gone; null when not signed in. */
  userFromJwt(jwt: string): Promise<string | 'deleted' | null>
  linkName(hostId: string): Promise<string | null>
  /** Meetings that are not cancelled and not over. */
  openMeetings(hostId: string): Promise<number>
  loadToken(hostId: string): Promise<string | null>
  /** True when Google confirms. Never throws. */
  revoke(token: string): Promise<boolean>
  deleteToken(hostId: string): Promise<void>
  /** Deletes the sign-in; the database deletes everything that belongs to it in the same step. */
  deleteUser(hostId: string): Promise<void>
}

const fail = (code: string, message: string): never => { throw new AvasaraError(code, message) }

/** POST host-actions { action: 'delete-account', confirm: '<own link name>' }. Safe to send again if it stopped half way. */
export async function deleteAccount(input: Record<string, unknown>, authHeader: string | null, d: AccountDeps): Promise<{ ok: true; googleRevoked: boolean }> {
  const jwt = /^Bearer (.+)$/.exec(authHeader ?? '')?.[1]
  const hostId = (jwt && (await d.userFromJwt(jwt))) || fail('AVA-1001', 'Please sign in again.')
  if (hostId === 'deleted') return { ok: true, googleRevoked: false }
  const name = await d.linkName(hostId)
  if (!name || typeof input.confirm !== 'string' || input.confirm.trim().toLowerCase() !== name) return fail('AVA-2005', 'Type your link name to confirm.')
  const noOpenMeetings = async (after = '') => {
    const n = await d.openMeetings(hostId)
    if (n) fail('AVA-2008', notOverMessage(n) + after)
  }
  await noOpenMeetings()
  const token = await d.loadToken(hostId)
  const googleRevoked = !token || await d.revoke(token)
  if (token) await d.deleteToken(hostId)
  // Someone may have booked while Google answered.
  await noOpenMeetings(token ? ' Google is already disconnected: reconnect it on My Home first, so your guest hears about it.' : '')
  await d.deleteUser(hostId)
  return { ok: true, googleRevoked }
}
