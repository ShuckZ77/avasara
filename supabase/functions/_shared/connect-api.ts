// Connect / disconnect a host's Google Calendar (server side of the "Connect Google Calendar" popup).
// The browser sends Google's one-time code plus the host's own Supabase session token; we exchange the code with the
// client secret (server only), check the granted scopes, encrypt the refresh token and store it (service role).
import { AvasaraError } from './core/model.ts'
import { encrypt } from './crypto.ts'
import { accessToken, APP_CALENDAR_SCOPES, appendSheetRows, CALENDAR_SCOPES, createCalendar, createSheet, exchangeCode, findAvasaraSheet, MAIL_SCOPE, revoke, SHEET_SCOPE, sheetUsable, syncSheetRows, type GoogleDeps } from './google.ts'
import { sheetRow, type SheetBooking } from './sheet-row.ts'

export interface ConnectDeps {
  google: GoogleDeps
  key: CryptoKey
  /** The signed-in host's id from their Supabase session token, or null if it isn't valid. */
  userFromJwt(jwt: string): Promise<string | null>
  /** `google_email` left out: keep the one saved before (Google sent no address this time). */
  saveToken(row: { host_id: string; enc_refresh: string; scopes: string; google_email?: string }): Promise<void>
  loadToken(hostId: string): Promise<string | null>
  deleteToken(hostId: string): Promise<void>
  decrypt(value: string): Promise<string>
  getSheetId(hostId: string): Promise<string | null>
  saveSheetId(hostId: string, sheetId: string | null): Promise<void>
  /** All of the host's bookings, for the one-time copy into a new sheet. */
  bookingsForSheet(hostId: string): Promise<SheetBooking[]>
  /** Booking emails: their own key (gmail.send only), in table google_mail. */
  loadMail(hostId: string): Promise<{ enc: string; email: string } | null>
  saveMail(row: { host_id: string; enc_refresh: string; google_email: string }): Promise<void>
  setMailNotify(hostId: string, on: boolean): Promise<void>
  deleteMail(hostId: string): Promise<void>
  /** The host's calendar mode (owner's switch, migration 0013), their Avasara calendar if made, and time zone. */
  calendarSetup(hostId: string): Promise<{ mode: 'primary' | 'avasara'; calendarId: string | null; timeZone: string }>
  saveAvasaraCalendarId(hostId: string, calendarId: string): Promise<void>
}

export interface GoogleStatusReply { connected: boolean; email?: string | null; calendar: boolean; sheetId: string | null }
export interface MailReply { mail: { connected: boolean; notify: boolean; email?: string } }
const FEATURES = { calendar: CALENDAR_SCOPES, sheet: [SHEET_SCOPE] } as const
type Feature = keyof typeof FEATURES
/** The calendar permissions a host's mode needs: main calendar (events.owned) or the Avasara calendar (app.created). */
const calendarScopes = (mode: 'primary' | 'avasara'): readonly string[] => (mode === 'avasara' ? APP_CALENDAR_SCOPES : CALENDAR_SCOPES)

const MESSAGES: Record<string, string> = {
  'AVA-1001': 'Please sign in again.',
  'AVA-1002': 'Reconnect Google to continue.',
  'AVA-1004': 'Avasara needs calendar access. Reconnect Google and tick both boxes.',
  'AVA-1007': 'Avasara needs permission to send you email. Try again and tick the box.',
  'AVA-1008': "Google didn't hand Avasara a new key for email. In your Google Account, open Security, then Your connections to third-party apps, remove Avasara, and turn this on again. You'll need to reconnect Google Calendar too.",
  'AVA-2005': 'Check the details and try again.',
}
const fail = (code: string): never => { throw new AvasaraError(code, MESSAGES[code]) }

async function hostFrom(authHeader: string | null, deps: ConnectDeps): Promise<string> {
  const jwt = /^Bearer (.+)$/.exec(authHeader ?? '')?.[1]
  return (jwt && (await deps.userFromJwt(jwt))) || fail('AVA-1001')
}

/** POST google-calendar { action: 'connect', code, features?: ['calendar' | 'sheet'] } | { action: 'sheet-off' } | { action: 'sheet-sync' } | { action: 'disconnect' }
 *  | { action: 'mail-connect', code } | { action: 'mail-on' | 'mail-off' }
 *  (with the host's session token). The calendar connection covers calendar and sheet; booking emails have their own. */
export async function googleCalendar(input: unknown, authHeader: string | null, deps: ConnectDeps): Promise<GoogleStatusReply | MailReply> {
  const body = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const hostId = await hostFrom(authHeader, deps)

  if (body.action === 'disconnect') {
    const enc = await deps.loadToken(hostId)
    if (enc) {
      // Tell Google to forget the grant too (best effort), then delete our copy.
      try { await revoke(deps.google, await deps.decrypt(enc)) } catch { /* already gone at Google */ }
      await deps.deleteToken(hostId)
    }
    // Google's revoke removes everything this app was granted, so the email key stopped working too.
    await deps.deleteMail(hostId)
    return { connected: false, calendar: false, sheetId: null }
  }

  if (body.action === 'mail-connect') {
    if (typeof body.code !== 'string' || body.code.length < 10 || body.code.length > 512) return fail('AVA-2005')
    const t = await exchangeCode(deps.google, body.code)
    if (!t.scopes.includes(MAIL_SCOPE) || !t.email) return fail('AVA-1007') // box unticked, or no address to send to
    // Google returns a key on first consent only. Turning emails off keeps ours, so this is rare: see AVA-1008.
    const enc = t.refreshToken ? await encrypt(deps.key, t.refreshToken) : (await deps.loadMail(hostId))?.enc
    if (!enc) return fail('AVA-1008')
    await deps.saveMail({ host_id: hostId, enc_refresh: enc, google_email: t.email })
    return { mail: { connected: true, notify: true, email: t.email } }
  }
  if (body.action === 'mail-on' || body.action === 'mail-off') {
    // Off only pauses (no revoke): Google's revoke would also remove the calendar's access.
    const m = (await deps.loadMail(hostId)) ?? fail('AVA-1002')
    await deps.setMailNotify(hostId, body.action === 'mail-on')
    return { mail: { connected: true, notify: body.action === 'mail-on', email: m.email } }
  }

  if (body.action === 'sheet-off') {
    await deps.saveSheetId(hostId, null) // stop updating; the sheet itself stays in the host's Drive
    return { connected: true, calendar: true, sheetId: null }
  }

  if (body.action === 'sheet-sync') {
    // "Update now": the same full sync as turning it on, with the access we already have.
    const enc = await deps.loadToken(hostId)
    if (!enc || !(await deps.getSheetId(hostId))) return fail('AVA-1002')
    return { connected: true, calendar: true, sheetId: await bringSheetUpToDate(await accessToken(deps.google, await deps.decrypt(enc)), hostId, deps) }
  }

  const features = (Array.isArray(body.features) && body.features.length ? body.features : ['calendar']) as Feature[]
  if (!features.every((f) => f in FEATURES)) return fail('AVA-2005')
  if (body.action !== 'connect' || typeof body.code !== 'string' || body.code.length < 10 || body.code.length > 512) return fail('AVA-2005')
  const t = await exchangeCode(deps.google, body.code)
  const setup = await deps.calendarSetup(hostId)
  const needed = features.flatMap((f) => (f === 'calendar' ? calendarScopes(setup.mode) : FEATURES[f]))
  if (!needed.every((s) => t.scopes.includes(s))) return fail('AVA-1004') // a box was unticked
  // Google returns a refresh token on first consent; when a feature is added later it may not. The stored one then
  // covers the newly granted scopes too (incremental authorisation), so keep it.
  const existing = await deps.loadToken(hostId)
  const enc = t.refreshToken ? await encrypt(deps.key, t.refreshToken) : existing
  if (!enc) return fail('AVA-1002')
  await deps.saveToken({ host_id: hostId, enc_refresh: enc, scopes: t.scopes.join(' '), ...(t.email ? { google_email: t.email } : {}) })

  let sheetId = await deps.getSheetId(hostId)
  if (features.includes('sheet')) {
    sheetId = await bringSheetUpToDate(t.accessToken, hostId, deps)
  }
  const calendarOn = calendarScopes(setup.mode).every((s) => t.scopes.includes(s))
  // Avasara mode: make the calendar now, so the host sees it in Google Calendar straight away (kept for reconnects).
  if (calendarOn && setup.mode === 'avasara' && !setup.calendarId) {
    await deps.saveAvasaraCalendarId(hostId, await createCalendar(deps.google, t.accessToken, setup.timeZone))
  }
  return { connected: true, email: t.email, calendar: calendarOn, sheetId }
}

/** Always the same sheet: the one we remember if it still exists, else Avasara's tagged sheet in this Drive (even renamed
 *  or moved), else a new one. Every booking ends up in it exactly once, with today's values. */
async function bringSheetUpToDate(at: string, hostId: string, deps: ConnectDeps): Promise<string> {
  let sheetId = await deps.getSheetId(hostId)
  if (sheetId && !(await sheetUsable(deps.google, at, sheetId))) sheetId = null
  sheetId ??= await findAvasaraSheet(deps.google, at)
  const rows = (await deps.bookingsForSheet(hostId)).map(sheetRow)
  if (sheetId) {
    await syncSheetRows(deps.google, at, sheetId, rows)
  } else {
    sheetId = (await createSheet(deps.google, at)).id
    await appendSheetRows(deps.google, at, sheetId, rows)
  }
  await deps.saveSheetId(hostId, sheetId)
  return sheetId
}
