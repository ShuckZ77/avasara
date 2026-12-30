// Google APIs used by Avasara, with fetch injected (tests use a fake; Deno uses the real one).
// Scopes (narrowest that work): calendar.freebusy (availability only) + calendar.events.owned (events on calendars
// the host owns). https://developers.google.com/calendar/api/auth
import type { TimeRange } from './core/types.ts'
import { FIXED_COLS, NOTE_COL, SHEET_HEADER, STATUS_COL, UPDATED_COL } from './sheet-row.ts'

export const CALENDAR_SCOPES = ['https://www.googleapis.com/auth/calendar.freebusy', 'https://www.googleapis.com/auth/calendar.events.owned']
/** The "Avasara calendar": busy times as above, plus a calendar the app creates and manages ("Make secondary Google
 *  calendars, and see, create, change, and delete events on them"). Both non-sensitive, so no Google review.
 *  https://developers.google.com/workspace/calendar/api/auth */
export const APP_CALENDAR_SCOPES = ['https://www.googleapis.com/auth/calendar.freebusy', 'https://www.googleapis.com/auth/calendar.app.created']

/** Booking emails: a SEPARATE grant with only "send email as you", plus who you are (to send to yourself).
 *  Sensitive scope, not restricted: https://developers.google.com/workspace/gmail/api/auth/scopes */
export const MAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.send'

export interface GoogleDeps { clientId: string; clientSecret: string; fetch: typeof fetch }
/** Google says the grant is gone (access removed in the Google account, or expired): ask the host to reconnect. */
export class GoogleRevoked extends Error {}
export class GoogleError extends Error {
  readonly status: number
  constructor(msg: string, status: number) { super(msg); this.status = status }
}

async function json(res: Response) {
  const body = await res.json().catch(() => ({}))
  if (res.ok) return body
  if (body?.error === 'invalid_grant' || res.status === 401) throw new GoogleRevoked(body?.error ?? 'revoked')
  throw new GoogleError(String(body?.error?.message ?? body?.error ?? res.status), res.status)
}

/** Sends one email from the account the token belongs to. `raw`: see host-mail.ts mimeRaw.
 *  https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/send */
export async function sendMail(g: GoogleDeps, token: string, raw: string): Promise<void> {
  await json(await g.fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', { method: 'POST', headers: auth(token), body: JSON.stringify({ raw }) }))
}

/** Popup code from Google Identity Services -> tokens. Popup mode uses redirect_uri 'postmessage'.
 *  https://developers.google.com/identity/protocols/oauth2/web-server#exchange-authorization-code */
export async function exchangeCode(g: GoogleDeps, code: string) {
  const body = new URLSearchParams({ code, client_id: g.clientId, client_secret: g.clientSecret, redirect_uri: 'postmessage', grant_type: 'authorization_code' })
  const t = await json(await g.fetch('https://oauth2.googleapis.com/token', { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }))
  return { accessToken: String(t.access_token), refreshToken: t.refresh_token ? String(t.refresh_token) : null, scopes: String(t.scope ?? '').split(' ').filter(Boolean), email: emailFromIdToken(t.id_token) }
}

/** https://developers.google.com/identity/protocols/oauth2/web-server#offline */
export async function accessToken(g: GoogleDeps, refreshToken: string): Promise<string> {
  const body = new URLSearchParams({ refresh_token: refreshToken, client_id: g.clientId, client_secret: g.clientSecret, grant_type: 'refresh_token' })
  return String((await json(await g.fetch('https://oauth2.googleapis.com/token', { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }))).access_token)
}

/** Disconnect: tell Google to forget the grant. https://developers.google.com/identity/protocols/oauth2/web-server#tokenrevoke */
export async function revoke(g: GoogleDeps, token: string): Promise<void> {
  await g.fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', body: new URLSearchParams({ token }), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' })

/** Busy blocks on the host's primary calendar, plus any `extra` calendars such as the Avasara one (no titles or details).
 *  An extra calendar that errors (deleted, say) is skipped; the primary one must answer.
 *  https://developers.google.com/calendar/api/v3/reference/freebusy/query */
export async function busy(g: GoogleDeps, token: string, from: Date, to: Date, extra: string[] = []): Promise<TimeRange[]> {
  const ids = ['primary', ...extra]
  const r = await json(await g.fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
    method: 'POST', headers: auth(token), body: JSON.stringify({ timeMin: from.toISOString(), timeMax: to.toISOString(), items: ids.map((id) => ({ id })) }),
  }))
  const primary = r?.calendars?.primary
  if (primary?.errors?.length) throw new GoogleError(`freeBusy: ${primary.errors[0]?.reason ?? 'error'}`, 502)
  return ids.flatMap((id) => {
    const c = r?.calendars?.[id]
    return c && !c.errors?.length ? (c.busy ?? []).map((b: { start: string; end: string }) => ({ start: new Date(b.start), end: new Date(b.end) })) : []
  })
}

/** The calendar a host's bookings go into, made once in their own Google account.
 *  https://developers.google.com/workspace/calendar/api/v3/reference/calendars/insert */
export async function createCalendar(g: GoogleDeps, token: string, timeZone: string): Promise<string> {
  const r = await json(await g.fetch('https://www.googleapis.com/calendar/v3/calendars', {
    method: 'POST', headers: auth(token),
    body: JSON.stringify({ summary: 'Avasara', description: 'Bookings made through your Avasara link. Created by Avasara; you can rename it or change its colour.', timeZone }),
  }))
  return String(r.id)
}

/** Google answered "not found" (for example the host deleted the Avasara calendar). */
export class GoogleNotFound extends Error {}
const cal = (calendarId: string) => `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`

export interface NewEvent { requestId: string; summary: string; description: string; start: Date; end: Date; guestEmail: string; guestName: string; /** false: phone call or in person, so no Meet link. */ meet: boolean; /** The host's own meeting link. */ location?: string
  /** On the Avasara calendar the host is added as a guest, so it also shows on their main calendar (no email: they created it). */
  hostEmail?: string }

/** Event with a Google Meet link (unless `meet` is false); Google emails the guest the invite (sendUpdates=all).
 *  https://developers.google.com/calendar/api/v3/reference/events/insert  ·  https://developers.google.com/calendar/api/guides/create-events */
export async function createEvent(g: GoogleDeps, token: string, e: NewEvent, calendarId = 'primary'): Promise<{ id: string; meetUrl: string | null }> {
  const res = await g.fetch(`${cal(calendarId)}?conferenceDataVersion=1&sendUpdates=all`, {
    method: 'POST', headers: auth(token), body: JSON.stringify({
      summary: e.summary, description: e.description, ...(e.location ? { location: e.location } : {}),
      start: { dateTime: e.start.toISOString() }, end: { dateTime: e.end.toISOString() },
      attendees: [{ email: e.guestEmail, displayName: e.guestName }, ...(e.hostEmail && e.hostEmail.toLowerCase() !== e.guestEmail.toLowerCase() ? [{ email: e.hostEmail }] : [])],
      ...(e.meet ? { conferenceData: { createRequest: { requestId: e.requestId, conferenceSolutionKey: { type: 'hangoutsMeet' } } } } : {}),
      // Google never emails the person who made the event, so Avasara asks Google for a reminder email to the host an hour
      // before. On the main calendar also a phone pop-up; on the Avasara calendar the host's invitation copy on the main
      // calendar already brings their usual pop-up, so one is enough. https://developers.google.com/calendar/api/v3/reference/events#reminders
      reminders: { useDefault: false, overrides: calendarId === 'primary' ? [{ method: 'email', minutes: 60 }, { method: 'popup', minutes: 10 }] : [{ method: 'email', minutes: 60 }] },
    }),
  })
  if (res.status === 404) throw new GoogleNotFound('calendar') // the calendar is gone: the caller makes a new one
  const r = await json(res)
  return { id: String(r.id), meetUrl: e.meet ? meetUrlOf(r) : null }
}

/** Move an event; Google tells the guest. https://developers.google.com/calendar/api/v3/reference/events/patch */
export async function moveEvent(g: GoogleDeps, token: string, eventId: string, start: Date, end: Date, calendarId = 'primary'): Promise<void> {
  await json(await g.fetch(`${cal(calendarId)}/${encodeURIComponent(eventId)}?sendUpdates=all`, {
    method: 'PATCH', headers: auth(token), body: JSON.stringify({ start: { dateTime: start.toISOString() }, end: { dateTime: end.toISOString() } }),
  }))
}

/** Cancel an event; Google tells the guest. Already gone (404/410) counts as done.
 *  https://developers.google.com/calendar/api/v3/reference/events/delete */
export async function cancelEvent(g: GoogleDeps, token: string, eventId: string, calendarId = 'primary'): Promise<void> {
  const res = await g.fetch(`${cal(calendarId)}/${encodeURIComponent(eventId)}?sendUpdates=all`, { method: 'DELETE', headers: auth(token) })
  if (res.ok || res.status === 404 || res.status === 410) return
  await json(res)
}

function meetUrlOf(event: { hangoutLink?: string; conferenceData?: { entryPoints?: { entryPointType?: string; uri?: string }[] } }): string | null {
  const uri = event.hangoutLink ?? event.conferenceData?.entryPoints?.find((p) => p.entryPointType === 'video')?.uri
  return uri && /^https:\/\/meet\.google\.com\//.test(uri) ? uri : null
}

/** The Google account's email, from the ID token Google returned over TLS in the same response (display only). */
function emailFromIdToken(idToken: unknown): string | null {
  if (typeof idToken !== 'string') return null
  try {
    const p = idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const email = JSON.parse(atob(p + '='.repeat((4 - (p.length % 4)) % 4))).email
    return typeof email === 'string' ? email : null
  } catch { return null }
}

// ---------------- Google Sheets: the host's "Avasara bookings" mirror ----------------
/** Only files the app creates (non-sensitive). https://developers.google.com/drive/api/guides/api-specific-auth */
export const SHEET_SCOPE = 'https://www.googleapis.com/auth/drive.file'
const TAB = 'Bookings'
const WIDTHS = [110, 100, 70, 70, 110, 160, 160, 220, 140, 100, 260, 230, 100, 140, 140, 260] // pixels, columns A-P

/** New spreadsheet in the host's Drive: bold frozen header, column widths, a note on Booking ID.
 *  https://developers.google.com/sheets/api/reference/rest/v4/spreadsheets/create
 *  https://developers.google.com/sheets/api/reference/rest/v4/spreadsheets/batchUpdate */
export async function createSheet(g: GoogleDeps, token: string): Promise<{ id: string; url: string }> {
  const r = await json(await g.fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST', headers: auth(token),
    body: JSON.stringify({ properties: { title: 'Avasara bookings' }, sheets: [{ properties: { title: TAB, gridProperties: { frozenRowCount: 1 } } }] }),
  }))
  const id = String(r.spreadsheetId)
  const tabId = Number(r.sheets?.[0]?.properties?.sheetId ?? 0)
  await putRange(g, token, id, `${TAB}!A1`, [SHEET_HEADER])
  await json(await g.fetch(`https://sheets.googleapis.com/v4/spreadsheets/${id}:batchUpdate`, {
    method: 'POST', headers: auth(token), body: JSON.stringify({ requests: [
      { repeatCell: { range: { sheetId: tabId, startRowIndex: 0, endRowIndex: 1 }, cell: { userEnteredFormat: { textFormat: { bold: true } } }, fields: 'userEnteredFormat.textFormat.bold' } },
      ...WIDTHS.map((px, i) => ({ updateDimensionProperties: { range: { sheetId: tabId, dimension: 'COLUMNS', startIndex: i, endIndex: i + 1 }, properties: { pixelSize: px }, fields: 'pixelSize' } })),
      { updateCells: { range: { sheetId: tabId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 1 }, rows: [{ values: [{ note: 'Used by Avasara to find and update this row. Please don\'t edit.' }] }], fields: 'note' } },
    ] }),
  }))
  // Hidden tag, so a reconnect finds this sheet even if the host renamed or moved it.
  // https://developers.google.com/drive/api/guides/properties
  await json(await g.fetch(`${DRIVE}/${id}?fields=id`, { method: 'PATCH', headers: auth(token), body: JSON.stringify({ appProperties: { [TAG_KEY]: TAG_VALUE } }) }))
  return { id, url: String(r.spreadsheetUrl ?? `https://docs.google.com/spreadsheets/d/${id}`) }
}

const DRIVE = 'https://www.googleapis.com/drive/v3/files'
const TAG_KEY = 'avasara'
const TAG_VALUE = 'bookings-v1'

/** Is this sheet still there (not deleted, not in the bin) and reachable with this Google account? */
export async function sheetUsable(g: GoogleDeps, token: string, id: string): Promise<boolean> {
  const res = await g.fetch(`${DRIVE}/${encodeURIComponent(id)}?fields=id,trashed`, { headers: auth(token) })
  if (res.status === 404 || res.status === 403) return false
  return !(await json(res)).trashed
}

/** Avasara's tagged sheet in this Drive (drive.file only sees files Avasara created), newest first, or null.
 *  https://developers.google.com/drive/api/guides/search-files */
export async function findAvasaraSheet(g: GoogleDeps, token: string): Promise<string | null> {
  const q = `appProperties has { key='${TAG_KEY}' and value='${TAG_VALUE}' } and trashed = false and mimeType = 'application/vnd.google-apps.spreadsheet'`
  const r = await json(await g.fetch(`${DRIVE}?q=${encodeURIComponent(q)}&orderBy=createdTime desc&pageSize=1&fields=files(id)`, { headers: auth(token) }))
  return r.files?.[0]?.id ?? null
}

/** Bring a found sheet up to date in one go: rows already there are rewritten, missing ones appended (no duplicates). */
export async function syncSheetRows(g: GoogleDeps, token: string, sheetId: string, rows: string[][]): Promise<void> {
  const { ids, notes } = await look(g, token, sheetId)
  if (notes === 'missing') await putRange(g, token, sheetId, `${TAB}!${NOTE_COL}1`, [[SHEET_HEADER[FIXED_COLS]]])
  if (notes === 'taken') rows = rows.map((row) => row.slice(0, FIXED_COLS))
  const at = new Map(ids.map((id, i) => [id, i + 1]))
  const existing = rows.filter((row) => at.has(row[0].replace(/^'/, '')))
  const missing = rows.filter((row) => !at.has(row[0].replace(/^'/, '')))
  if (existing.length) {
    await json(await g.fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values:batchUpdate`, {
      method: 'POST', headers: auth(token), body: JSON.stringify({ valueInputOption: 'USER_ENTERED',
        data: existing.map((row) => ({ range: `${TAB}!A${at.get(row[0].replace(/^'/, ''))}`, values: [row] })) }),
    }))
  }
  await appendSheetRows(g, token, sheetId, missing)
}

/** USER_ENTERED: real dates/times/numbers; free text is apostrophe-prefixed by sheetRow, so it stays text.
 *  https://developers.google.com/sheets/api/reference/rest/v4/spreadsheets.values/update */
async function putRange(g: GoogleDeps, token: string, sheetId: string, range: string, values: string[][]) {
  await json(await g.fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`, {
    method: 'PUT', headers: auth(token), body: JSON.stringify({ range, values }),
  }))
}

/** One read: every booking id (column A, in row order) and whether column P is ours, still empty, or used by the host.
 *  https://developers.google.com/sheets/api/reference/rest/v4/spreadsheets.values/batchGet */
async function look(g: GoogleDeps, token: string, sheetId: string): Promise<{ ids: string[]; notes: 'ours' | 'missing' | 'taken' }> {
  const q = [`${TAB}!A:A`, `${TAB}!${NOTE_COL}1`].map((r) => `ranges=${encodeURIComponent(r)}`).join('&')
  const r = await json(await g.fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values:batchGet?${q}`, { headers: auth(token) }))
  const [a, p] = (r.valueRanges ?? []) as { values?: string[][] }[]
  const title = p?.values?.[0]?.[0] ?? ''
  return { ids: (a?.values ?? []).map((row) => row[0] ?? ''), notes: title === SHEET_HEADER[FIXED_COLS] ? 'ours' : title ? 'taken' : 'missing' }
}
/** Row number (1-based) of a booking, or null. */
async function rowOf(g: GoogleDeps, token: string, sheetId: string, bookingId: string): Promise<number | null> {
  const i = (await look(g, token, sheetId)).ids.indexOf(bookingId)
  return i >= 0 ? i + 1 : null
}

/** Write a booking's row: update it if it is there, otherwise append it.
 *  https://developers.google.com/sheets/api/reference/rest/v4/spreadsheets.values/append */
export async function upsertSheetRow(g: GoogleDeps, token: string, sheetId: string, row: string[]): Promise<void> {
  const n = await rowOf(g, token, sheetId, row[0].replace(/^'/, ''))
  if (n) return putRange(g, token, sheetId, `${TAB}!A${n}`, [row])
  await appendSheetRows(g, token, sheetId, [row])
}

/** Several rows at once (the one-time copy of past bookings). */
export async function appendSheetRows(g: GoogleDeps, token: string, sheetId: string, rows: string[][]): Promise<void> {
  if (!rows.length) return
  await json(await g.fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(`${TAB}!A1`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`, {
    method: 'POST', headers: auth(token), body: JSON.stringify({ values: rows }),
  }))
}

/** The host's private note: only its own cell. Returns false when the host uses column P for something else. */
export async function setSheetNote(g: GoogleDeps, token: string, sheetId: string, bookingId: string, note: string): Promise<boolean> {
  const { ids, notes } = await look(g, token, sheetId)
  const n = ids.indexOf(bookingId) + 1
  if (notes === 'taken' || !n) return false
  await json(await g.fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values:batchUpdate`, {
    method: 'POST', headers: auth(token), body: JSON.stringify({ valueInputOption: 'USER_ENTERED', data: [
      ...(notes === 'missing' ? [{ range: `${TAB}!${NOTE_COL}1`, values: [[SHEET_HEADER[FIXED_COLS]]] }] : []),
      { range: `${TAB}!${NOTE_COL}${n}`, values: [[note ? `'${note}` : '']] },
    ] }),
  }))
  return true
}

/** Host cancel: update Status (J) and Last updated (O) of the booking's row.
 *  https://developers.google.com/sheets/api/reference/rest/v4/spreadsheets.values/batchUpdate */
export async function setSheetStatus(g: GoogleDeps, token: string, sheetId: string, bookingId: string, status: string, updated: string): Promise<void> {
  const n = await rowOf(g, token, sheetId, bookingId)
  if (!n) return
  await json(await g.fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values:batchUpdate`, {
    method: 'POST', headers: auth(token), body: JSON.stringify({ valueInputOption: 'USER_ENTERED', data: [
      { range: `${TAB}!${STATUS_COL}${n}`, values: [[status]] }, { range: `${TAB}!${UPDATED_COL}${n}`, values: [[updated]] },
    ] }),
  }))
}
