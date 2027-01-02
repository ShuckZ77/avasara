// "Delete my account" (Profile). Who is deleted comes only from the verified session, never from the request.
// How it works, and why meetings must be over first: docs/modules/auth-and-tokens.md
import type { BookingRecord, HostCalendar } from './booking-api.ts'
import { notOverMessage } from './core/account.ts'
import { AvasaraError } from './core/model.ts'
import { GoogleError, GoogleRevoked } from './google.ts'

export interface AccountDeps {
  /** The signed-in person's id; 'deleted' when the session is real but its account is already gone; null when not signed in. */
  userFromJwt(jwt: string): Promise<string | 'deleted' | null>
  linkName(hostId: string): Promise<string | null>
  /** Meetings that are not cancelled and not over. */
  openMeetings(hostId: string): Promise<number>
  /** Where the events of cancelled meetings that are not over were. */
  cancelledEvents(hostId: string): Promise<Pick<BookingRecord, 'google_event_id' | 'google_calendar_id'>[]>
  /** Null when Google is not connected, or must be reconnected. */
  calendar(hostId: string): Promise<HostCalendar | null>
  loadToken(hostId: string): Promise<string | null>
  /** True when Google confirms. Never throws. */
  revoke(token: string): Promise<boolean>
  deleteToken(hostId: string): Promise<void>
  /** Deletes the sign-in; the database deletes everything that belongs to it in the same step. */
  deleteUser(hostId: string): Promise<void>
  log(line: Record<string, unknown>): void
}

const fail = (code: string, message: string): never => { throw new AvasaraError(code, message) }

/** Google said no for good (access removed, or not allowed), so trying again later would not help. */
const isFinal = (e: unknown) => e instanceof GoogleRevoked
  || (e instanceof GoogleError && e.status < 500 && e.status !== 429 && !/limit/i.test(e.message)) // 403 is also "rate limit": https://developers.google.com/workspace/calendar/api/guides/errors

/** A cancel Google missed is tried again in the background, which needs the access we are about to end. So it is finished
 *  here first: Google then tells the guest. An event that is already gone stays gone, and nobody is emailed twice. */
async function finishCancels(hostId: string, d: AccountDeps): Promise<void> {
  const events = await d.cancelledEvents(hostId)
  if (!events.length) return
  try {
    const cal = await d.calendar(hostId)
    for (let i = 0; cal && i < events.length; i += 5) {
      await Promise.all(events.slice(i, i + 5).map(async (b) => {
        try { await cal.cancel(b.google_event_id!, b.google_calendar_id ?? null) } catch (e) { if (!isFinal(e)) throw e }
      }))
    }
  } catch (e) {
    if (isFinal(e)) return
    d.log({ account: 'finish-cancels', failed: e instanceof Error ? e.name : 'error' })
    fail('AVA-4002', 'We couldn’t reach Google to make sure the guests of your cancelled meetings know. Nothing is deleted. Try again in a minute.')
  }
}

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
  if (token) await finishCancels(hostId, d)
  const googleRevoked = !token || await d.revoke(token)
  try {
    // Not confirmed: the token stays until the account goes, so a second try asks Google again and never claims too much.
    if (token && googleRevoked) await d.deleteToken(hostId)
    // Someone may have booked while Google answered.
    await noOpenMeetings(token ? ` Google ${googleRevoked ? 'is' : 'may be'} disconnected already: reconnect it on My Home first, so your guest hears about it.` : '')
    await d.deleteUser(hostId)
  } catch (e) {
    if (e instanceof AvasaraError) throw e
    d.log({ account: 'delete', failed: e instanceof Error ? e.name : 'error', dbCode: (e as { code?: string })?.code })
    return fail('AVA-2009', 'We couldn’t finish deleting your account. Try again. If you keep it and use Google Calendar, connect Google again on My Home.')
  }
  return { ok: true, googleRevoked }
}
