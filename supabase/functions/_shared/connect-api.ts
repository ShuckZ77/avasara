// Connect / disconnect a host's Google Calendar (server side of the "Connect Google Calendar" popup).
// The browser sends Google's one-time code plus the host's own Supabase session token; we exchange the code with the
// client secret (server only), check the granted scopes, encrypt the refresh token and store it (service role).
import { AvasaraError } from './core/model.ts'
import { encrypt } from './crypto.ts'
import { accessToken, APP_CALENDAR_SCOPES, appendSheetRows, CALENDAR_LIST_SCOPE, CALENDAR_SCOPES, checkable, createCalendar, createSheet, exchangeCode, findAvasaraSheet, GoogleRevoked, otherCalendars, revoke, SHEET_SCOPE, sheetUsable, syncSheetRows, type GoogleDeps, type OtherCalendar } from './google.ts'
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
  /** Google says this access is gone: Home asks the host to reconnect. */
  markBroken(hostId: string): Promise<void>
  decrypt(value: string): Promise<string>
  getSheetId(hostId: string): Promise<string | null>
  saveSheetId(hostId: string, sheetId: string | null): Promise<void>
  /** All of the host's bookings, for the one-time copy into a new sheet. */
  bookingsForSheet(hostId: string): Promise<SheetBooking[]>
  /** The host's calendar mode (owner's switch, migration 0013), their Avasara calendar if made, and time zone. */
  calendarSetup(hostId: string): Promise<{ mode: 'primary' | 'avasara'; calendarId: string | null; timeZone: string }>
  saveAvasaraCalendarId(hostId: string, calendarId: string): Promise<void>
  /** The connected Google account and the calendars it checks beside the main one. `ids` is undefined before migration 0017;
   *  null: nothing is connected. */
  busyCalendars(hostId: string): Promise<{ email: string | null; ids?: string[] } | null>
  saveBusyCalendars(hostId: string, ids: string[]): Promise<void>
}
/** The list a host picks from (names are shown, never stored), and what was picked before. */
export interface CalendarListReply { calendars: OtherCalendar[]; chosen: string[]; /** Whose list this is; sent back when saving. */ account: string | null }
export const MAX_BUSY_CALENDARS = 10 // as in migration 0017
const CALENDAR_ID = /^[^\s,"\\]{3,254}$/

export interface GoogleStatusReply { connected: boolean; email?: string | null; calendar: boolean; sheetId: string | null; /** Disconnect: did Google confirm? */ revoked?: boolean }
const FEATURES = { calendar: CALENDAR_SCOPES, sheet: [SHEET_SCOPE] } as const
type Feature = keyof typeof FEATURES
/** The calendar permissions a host's mode needs: main calendar (events.owned) or the Avasara calendar (app.created). */
const calendarScopes = (mode: 'primary' | 'avasara'): readonly string[] => (mode === 'avasara' ? APP_CALENDAR_SCOPES : CALENDAR_SCOPES)

const MESSAGES: Record<string, string> = {
  'AVA-1001': 'Please sign in again.',
  'AVA-1002': 'Reconnect Google to continue.',
  'AVA-1004': 'Avasara needs calendar access. Reconnect Google and tick both boxes.',
  'AVA-1009': 'Google did not share the list of your calendars. Try again and allow it.',
  'AVA-2005': 'Check the details and try again.',
}
const fail = (code: string): never => { throw new AvasaraError(code, MESSAGES[code]) }

async function hostFrom(authHeader: string | null, deps: ConnectDeps): Promise<string> {
  const jwt = /^Bearer (.+)$/.exec(authHeader ?? '')?.[1]
  return (jwt && (await deps.userFromJwt(jwt))) || fail('AVA-1001')
}

/** POST google-calendar { action: 'list-calendars', code } | { action: 'busy-calendars', ids, account }: see below.
 *  POST google-calendar { action: 'connect', code, features?: ['calendar' | 'sheet'] } | { action: 'sheet-off' } | { action: 'sheet-sync' } | { action: 'disconnect' }
 *  (with the host's session token). One connection covers calendar and sheet. */
export async function googleCalendar(input: unknown, authHeader: string | null, deps: ConnectDeps): Promise<GoogleStatusReply | CalendarListReply | { busyCalendars: number }> {
  const body = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const hostId = await hostFrom(authHeader, deps)

  if (body.action === 'disconnect') {
    const enc = await deps.loadToken(hostId)
    let revoked = true
    if (enc) {
      // Tell Google to forget the grant too, then delete our copy either way. Not confirmed: the host is told how to do it.
      revoked = await deps.decrypt(enc).then((t) => revoke(deps.google, t)).catch(() => false)
      await deps.deleteToken(hostId)
    }
    return { connected: false, calendar: false, sheetId: null, revoked }
  }

  if (body.action === 'sheet-off') {
    await deps.saveSheetId(hostId, null) // stop updating; the sheet itself stays in the host's Drive
    return { connected: true, calendar: true, sheetId: null }
  }

  if (body.action === 'sheet-sync') {
    // "Update now": the same full sync as turning it on, with the access we already have.
    const enc = await deps.loadToken(hostId)
    if (!enc || !(await deps.getSheetId(hostId))) return fail('AVA-1002')
    let at: string
    try { at = await accessToken(deps.google, await deps.decrypt(enc)) } catch (e) {
      if (!(e instanceof GoogleRevoked)) throw e
      await deps.markBroken(hostId)
      return fail('AVA-1002')
    }
    return { connected: true, calendar: true, sheetId: await bringSheetUpToDate(at, hostId, deps) }
  }

  if (body.action === 'list-calendars') return listCalendars(body.code, hostId, deps)
  if (body.action === 'busy-calendars') {
    const ids = Array.isArray(body.ids) ? [...new Set(body.ids as unknown[])] : fail('AVA-2005')
    if (ids.length > MAX_BUSY_CALENDARS || !ids.every((id): id is string => typeof id === 'string' && CALENDAR_ID.test(id))) return fail('AVA-2005')
    const now = await deps.busyCalendars(hostId)
    if (!now?.ids) return fail('AVA-1002')
    // Another account was connected while the list was open (in another tab, say): its calendars are others.
    if (ids.length && (body.account ?? null) !== now.email) throw new AvasaraError('AVA-1010', 'Another Google account is connected now. Open the list again.')
    await deps.saveBusyCalendars(hostId, ids)
    return { busyCalendars: ids.length }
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

/** The names of the host's calendars, with a permission asked for this one look and not stored. Only calendars the saved
 *  connection can check are offered, so a tick always works. */
async function listCalendars(code: unknown, hostId: string, deps: ConnectDeps): Promise<CalendarListReply> {
  if (typeof code !== 'string' || code.length < 10 || code.length > 512) return fail('AVA-2005')
  const now = await deps.busyCalendars(hostId)
  const enc = await deps.loadToken(hostId)
  if (!now?.ids || !enc) return fail('AVA-1002')
  const once = await exchangeCode(deps.google, code)
  if (!once.scopes.includes(CALENDAR_LIST_SCOPE)) return fail('AVA-1009')
  // Another account's calendars would look right here and never be checked.
  if (now.email && once.email && now.email.toLowerCase() !== once.email.toLowerCase()) {
    throw new AvasaraError('AVA-1010', `That was another Google account. Choose ${now.email}, the one you connected.`)
  }
  let at: string
  try { at = await accessToken(deps.google, await deps.decrypt(enc)) } catch (e) {
    if (!(e instanceof GoogleRevoked)) throw e
    await deps.markBroken(hostId)
    return fail('AVA-1002')
  }
  const avasara = (await deps.calendarSetup(hostId)).calendarId
  const all = (await otherCalendars(deps.google, once.accessToken)).filter((c) => c.id !== avasara && CALENDAR_ID.test(c.id))
  // Chosen earlier and still blocking time, but not in the list any more: shown, or the next Save would drop it unseen.
  for (const id of now.ids) if (!all.some((c) => c.id === id)) all.push({ id, name: 'A calendar you chose earlier', own: false })
  const ok = await checkable(deps.google, at, all.map((c) => c.id))
  return { calendars: all.filter((c) => ok.has(c.id)), chosen: now.ids.filter((id) => ok.has(id)), account: now.email }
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
