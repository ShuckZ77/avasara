// Google APIs used by Avasara, with fetch injected (tests use a fake; Deno uses the real one).
// Scopes (narrowest that work): calendar.freebusy (availability only) + calendar.events.owned (events on calendars
// the host owns). https://developers.google.com/calendar/api/auth
import type { TimeRange } from './core/types.ts'
import { ANSWERS_COL, FIXED_COLS, NOTE_COL, SHEET_HEADER, STATUS_COL, UPDATED_COL } from './sheet-row.ts'

export const CALENDAR_SCOPES = ['https://www.googleapis.com/auth/calendar.freebusy', 'https://www.googleapis.com/auth/calendar.events.owned']
/** The "Avasara calendar": busy times as above, plus a calendar the app creates and manages ("Make secondary Google
 *  calendars, and see, create, change, and delete events on them"). Both non-sensitive, so no Google review.
 *  https://developers.google.com/workspace/calendar/api/auth */
export const APP_CALENDAR_SCOPES = ['https://www.googleapis.com/auth/calendar.freebusy', 'https://www.googleapis.com/auth/calendar.app.created']

/** To show a host the names of their calendars, once, when they choose which ones block their time. Asked on its own and not
 *  kept: checking busy times needs only calendar.freebusy. https://developers.google.com/workspace/calendar/api/v3/reference/calendarList/list */
export const CALENDAR_LIST_SCOPE = 'https://www.googleapis.com/auth/calendar.calendarlist.readonly'

export interface GoogleDeps { clientId: string; clientSecret: string; fetch: typeof fetch }
/** Google says the grant is gone (access removed in the Google account, or expired): ask the host to reconnect. */
export class GoogleRevoked extends Error {}
export class GoogleError extends Error {
  readonly status: number
  constructor(msg: string, status: number) { super(msg); this.status = status }
}

/** Google refused OUR app (wrong, expired or deleted client secret), not the host: only the owner can fix it. */
export class GoogleSetup extends Error { override readonly name = 'GoogleSetup' }

/** Every call gets a time limit, so a slow Google can't keep a guest waiting. A call that timed out may still have worked at
 *  Google: making an event is safe to repeat (eventIdFor). Making a calendar is not, so it gets longer, as do sheets.
 *  https://developer.mozilla.org/docs/Web/API/AbortSignal/timeout_static */
export const withLimit = (f: typeof fetch, quickMs = 5_000, slowMs = 20_000): typeof fetch =>
  (url, init) => f(url, { ...init, signal: AbortSignal.timeout(/oauth2\.|\/freeBusy|\/events/.test(String(url)) ? quickMs : slowMs) })

async function json(res: Response) {
  if (res.ok) return res.json() // an answer cut off halfway is a failure
  const body = await res.json().catch(() => ({}))
  if (body?.error === 'invalid_grant' || res.status === 401) throw new GoogleRevoked(body?.error ?? 'revoked')
  throw new GoogleError(String(body?.error?.message ?? body?.error ?? res.status), res.status)
}

/** The token address. 'invalid_grant' means the host's access is gone. 'unauthorized_client': the grant was made for another
 *  client ID (ours was changed), so only reconnecting helps. 'invalid_client' (401) is about our own secret.
 *  https://developers.google.com/identity/protocols/oauth2/web-server#authorization-errors */
async function token(g: GoogleDeps, body: URLSearchParams) {
  const res = await g.fetch('https://oauth2.googleapis.com/token', { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })
  const error = res.ok ? null : (await res.clone().json().catch(() => null))?.error
  if (error === 'unauthorized_client') throw new GoogleRevoked(error)
  if (error !== 'invalid_grant' && (res.status === 401 || String(error).endsWith('_client'))) throw new GoogleSetup(String(error))
  return json(res)
}

/** Does Google accept our client ID and secret? Asked with a made-up refresh token: Google checks the app first (tried
 *  2 Jan 2027 with a wrong secret: invalid_client), so 'invalid_grant' means our part is fine. undefined: couldn't tell. */
export async function appSecretOk(g: GoogleDeps): Promise<boolean | undefined> {
  try { await accessToken(g, 'health-check') } catch (e) { return e instanceof GoogleRevoked ? true : e instanceof GoogleSetup ? false : undefined }
}

/** Popup code from Google Identity Services -> tokens. Popup mode uses redirect_uri 'postmessage'.
 *  https://developers.google.com/identity/protocols/oauth2/web-server#exchange-authorization-code */
export async function exchangeCode(g: GoogleDeps, code: string) {
  const body = new URLSearchParams({ code, client_id: g.clientId, client_secret: g.clientSecret, redirect_uri: 'postmessage', grant_type: 'authorization_code' })
  const t = await token(g, body)
  return { accessToken: String(t.access_token), refreshToken: t.refresh_token ? String(t.refresh_token) : null, scopes: String(t.scope ?? '').split(' ').filter(Boolean), email: emailFromIdToken(t.id_token) }
}

/** https://developers.google.com/identity/protocols/oauth2/web-server#offline */
export async function accessToken(g: GoogleDeps, refreshToken: string): Promise<string> {
  const body = new URLSearchParams({ refresh_token: refreshToken, client_id: g.clientId, client_secret: g.clientSecret, grant_type: 'refresh_token' })
  return String((await token(g, body)).access_token)
}

/** Disconnect: tell Google to forget the grant. True when Google confirms, also when it was already gone ('invalid_token').
 *  https://developers.google.com/identity/protocols/oauth2/web-server#tokenrevoke */
export async function revoke(g: GoogleDeps, token: string): Promise<boolean> {
  const res = await g.fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', body: new URLSearchParams({ token }), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })
  return res.ok || (res.status === 400 && (await res.json().catch(() => null))?.error === 'invalid_token')
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' })

/** Busy blocks on the host's primary calendar, plus any `extra` calendars such as the Avasara one (no titles or details).
 *  An extra calendar that errors (deleted, say) is skipped; the primary one must answer.
 *  https://developers.google.com/calendar/api/v3/reference/freebusy/query */
export async function busy(g: GoogleDeps, token: string, from: Date, to: Date, extra: string[] = []): Promise<TimeRange[]> {
  const ids = [...new Set(['primary', ...extra])]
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

export interface OtherCalendar { id: string; name: string; /** Theirs, not one somebody shared with them. */ own: boolean }
/** The host's calendars beside the main one, their own first. Without Google's ready-made ones (holidays, birthdays);
 *  with those the host has hidden in Google Calendar, which can still block time.
 *  https://developers.google.com/workspace/calendar/api/v3/reference/calendarList */
export async function otherCalendars(g: GoogleDeps, token: string): Promise<OtherCalendar[]> {
  const fields = encodeURIComponent('items(id,summary,summaryOverride,primary,accessRole)')
  const r = await json(await g.fetch(`https://www.googleapis.com/calendar/v3/users/me/calendarList?maxResults=250&showHidden=true&minAccessRole=freeBusyReader&fields=${fields}`, { headers: auth(token) }))
  return ((r.items ?? []) as { id: string; summary?: string; summaryOverride?: string; primary?: boolean; accessRole?: string }[])
    .filter((c) => !c.primary && !c.id.endsWith('@group.v.calendar.google.com'))
    .map((c) => ({ id: c.id, name: (c.summaryOverride || c.summary || c.id).slice(0, 100), own: c.accessRole === 'owner' }))
    .sort((a, b) => Number(b.own) - Number(a.own) || a.name.localeCompare(b.name))
}

/** Which of these calendars this access can check. Google answers "notFound" for the others; any other trouble passes.
 *  Google takes at most 50 in one call: https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query */
export async function checkable(g: GoogleDeps, token: string, ids: string[], now = new Date()): Promise<Set<string>> {
  if (ids.length > 50) return new Set((await Promise.all([ids.slice(0, 50), ids.slice(50)].map((part) => checkable(g, token, part, now)))).flatMap((s) => [...s]))
  if (!ids.length) return new Set()
  const r = await json(await g.fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
    method: 'POST', headers: auth(token), body: JSON.stringify({ timeMin: now.toISOString(), timeMax: new Date(now.getTime() + 60_000).toISOString(), items: ids.map((id) => ({ id })) }),
  }))
  return new Set(ids.filter((id) => !r?.calendars?.[id]?.errors?.some((e: { reason?: string }) => e.reason === 'notFound')))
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

/** Google answered "not found" (for example the host deleted the event or the Avasara calendar). */
export class GoogleNotFound extends Error {}
const cal = (calendarId: string) => `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`

/** The event's own id, made from the booking's, so trying again finds the first event instead of making a second. Google
 *  allows a-v and 0-9, 5 to 1024 long, unique per calendar; a UUID without hyphens fits. `n`: the next one, for when the
 *  host deleted the event (its id stays taken). https://developers.google.com/workspace/calendar/api/v3/reference/events#id */
export const EVENT_IDS = 5
export const eventIdFor = (bookingId: string, n = 0) => bookingId.replaceAll('-', '') + (n ? `r${n}` : '')

export interface NewEvent { bookingId: string; summary: string; description: string; start: Date; end: Date; guestEmail: string; guestName: string; /** false: phone call or in person, so no Meet link. */ meet: boolean; /** The host's own meeting link. */ location?: string
  /** On the Avasara calendar the host is added as a guest, so it also shows on their main calendar (no email: they created it). */
  hostEmail?: string
  /** The host's own reminders, minutes before (null = off). Left out: an email an hour before, plus a 10-minute pop-up on
   *  the main calendar (where there is no invitation copy to bring one). */
  reminders?: { email: number | null; popup: number | null } }

/** Event with a Google Meet link (unless `meet` is false); Google emails the guest the invite (sendUpdates=all).
 *  Safe to repeat: 409 means the id exists, so an earlier try worked (or the host deleted that event: then the next id).
 *  https://developers.google.com/calendar/api/v3/reference/events/insert  ·  https://developers.google.com/calendar/api/guides/create-events
 *  https://developers.google.com/workspace/calendar/api/guides/errors#409_the_requested_identifier_already_exists */
export async function createEvent(g: GoogleDeps, token: string, e: NewEvent, calendarId = 'primary'): Promise<{ id: string; meetUrl: string | null }> {
  const insert = (id: string) => g.fetch(`${cal(calendarId)}?conferenceDataVersion=1&sendUpdates=all`, {
    method: 'POST', headers: auth(token), body: JSON.stringify({
      id, summary: e.summary, description: e.description, ...(e.location ? { location: e.location } : {}),
      start: { dateTime: e.start.toISOString() }, end: { dateTime: e.end.toISOString() },
      attendees: [{ email: e.guestEmail, displayName: e.guestName }, ...(e.hostEmail && e.hostEmail.toLowerCase() !== e.guestEmail.toLowerCase() ? [{ email: e.hostEmail }] : [])],
      // A fresh requestId each time: Google ignores a repeated one, and the event would get no link.
      // https://developers.google.com/workspace/calendar/api/v3/reference/events#conferenceData.createRequest.requestId
      ...(e.meet ? { conferenceData: { createRequest: { requestId: crypto.randomUUID(), conferenceSolutionKey: { type: 'hangoutsMeet' } } } } : {}),
      // Google never emails the person who made the event, so Avasara asks Google for a reminder email to the host an hour
      // before. On the main calendar also a phone pop-up; on the Avasara calendar the host's invitation copy on the main
      // calendar already brings their usual pop-up, so one is enough. https://developers.google.com/calendar/api/v3/reference/events#reminders
      reminders: { useDefault: false, overrides: e.reminders
        ? [...(e.reminders.email ? [{ method: 'email', minutes: e.reminders.email }] : []), ...(e.reminders.popup ? [{ method: 'popup', minutes: e.reminders.popup }] : [])]
        : calendarId === 'primary' ? [{ method: 'email', minutes: 60 }, { method: 'popup', minutes: 10 }] : [{ method: 'email', minutes: 60 }] },
    }),
  })
  for (let n = 0; n < EVENT_IDS; n++) {
    const id = eventIdFor(e.bookingId, n)
    const res = await insert(id)
    if (res.status === 404) throw new GoogleNotFound('calendar') // the calendar is gone: the caller makes a new one
    if (res.status !== 409) { const r = await json(res); return { id: String(r.id), meetUrl: e.meet ? meetUrlOf(r) : null } }
    // https://developers.google.com/workspace/calendar/api/v3/reference/events/get (deleted events come back as "cancelled")
    const there = await json(await g.fetch(`${cal(calendarId)}/${id}`, { headers: auth(token) }))
    if (there.status === 'cancelled') continue
    if (Date.parse(there.start?.dateTime) !== e.start.getTime() || Date.parse(there.end?.dateTime) !== e.end.getTime()) await moveEvent(g, token, id, e.start, e.end, calendarId)
    return { id, meetUrl: e.meet ? meetUrlOf(there) : null }
  }
  throw new GoogleError('every event id is taken', 409)
}

/** Move an event; Google tells the guest. Throws GoogleNotFound when the host deleted it: 404, 410, or an answer whose
 *  status is "cancelled" (how Google shows a deleted event: https://developers.google.com/workspace/calendar/api/v3/reference/events#status).
 *  https://developers.google.com/calendar/api/v3/reference/events/patch */
export async function moveEvent(g: GoogleDeps, token: string, eventId: string, start: Date, end: Date, calendarId = 'primary'): Promise<void> {
  const res = await g.fetch(`${cal(calendarId)}/${encodeURIComponent(eventId)}?sendUpdates=all`, {
    method: 'PATCH', headers: auth(token), body: JSON.stringify({ start: { dateTime: start.toISOString() }, end: { dateTime: end.toISOString() } }),
  })
  if (res.status === 404 || res.status === 410 || (await json(res)).status === 'cancelled') throw new GoogleNotFound('event')
}

/** Cancel an event; Google tells the guest. Already deleted (410) is not an error, just 'gone'. 404 is 'unseen': never made,
 *  or in a calendar this account can't see.
 *  https://developers.google.com/calendar/api/v3/reference/events/delete */
export async function cancelEvent(g: GoogleDeps, token: string, eventId: string, calendarId = 'primary'): Promise<'removed' | 'gone' | 'unseen'> {
  const res = await g.fetch(`${cal(calendarId)}/${encodeURIComponent(eventId)}?sendUpdates=all`, { method: 'DELETE', headers: auth(token) })
  if (res.status === 410) return 'gone'
  if (res.status === 404) return 'unseen'
  if (!res.ok) await json(res)
  return 'removed'
}

/** Was this event deleted in Google Calendar? "get" returns deleted events as "cancelled", but an event moved to another
 *  calendar leaves a "cancelled" one behind too. Only on the organizer's calendar does a deleted one keep its details, so
 *  `organizer.self` tells them apart. Not found can also mean "not this account's", so that throws.
 *  https://developers.google.com/workspace/calendar/api/v3/reference/events#status
 *  https://developers.google.com/workspace/calendar/api/v3/reference/events/get
 *  https://developers.google.com/workspace/calendar/api/guides/performance#partial-response */
export async function eventDeleted(g: GoogleDeps, token: string, eventId: string, calendarId = 'primary'): Promise<boolean> {
  const e = await json(await g.fetch(`${cal(calendarId)}/${encodeURIComponent(eventId)}?fields=status,organizer/self`, { headers: auth(token) }))
  return e.status === 'cancelled' && e.organizer?.self === true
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
const WIDTHS = [110, 100, 70, 70, 110, 160, 160, 220, 140, 100, 260, 230, 100, 140, 140, 260, 260] // pixels, columns A-Q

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
  const found = await look(g, token, sheetId)
  const notes = await titled(g, token, sheetId, NOTE_COL, found.notes)
  const answers = rows.some((row) => row[FIXED_COLS + 1]) ? await titled(g, token, sheetId, ANSWERS_COL, found.answers) : found.answers
  const at = new Map(found.ids.map((id, i) => [id, i + 1]))
  const existing = rows.filter((row) => at.has(row[0].replace(/^'/, '')))
  const missing = rows.filter((row) => !at.has(row[0].replace(/^'/, '')))
  if (existing.length) {
    await json(await g.fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values:batchUpdate`, {
      method: 'POST', headers: auth(token), body: JSON.stringify({ valueInputOption: 'USER_ENTERED',
        data: existing.map((row) => ({ range: `${TAB}!A${at.get(row[0].replace(/^'/, ''))}`, values: [cells(row)] })) }),
    }))
  }
  await appendSheetRows(g, token, sheetId, missing.map(cells))

  /** Without the host's own columns. Null leaves a cell as it is:
   *  https://developers.google.com/sheets/api/reference/rest/v4/spreadsheets.values#ValueRange */
  function cells(row: string[]): Cells {
    const all = answers === 'taken' ? row.slice(0, FIXED_COLS + 1) : row
    if (notes !== 'taken') return all
    return all.length > FIXED_COLS + 1 ? [...all.slice(0, FIXED_COLS), null, all[FIXED_COLS + 1]] : all.slice(0, FIXED_COLS)
  }
}
type Cells = (string | null)[]
type Column = 'ours' | 'missing' | 'taken'

/** Gives an empty column P or Q its title. A host may have deleted the empty columns at the end: Google then answers 400, and
 *  the bookings must still be written, without that column. */
async function titled(g: GoogleDeps, token: string, sheetId: string, name: string, column: Column): Promise<Column> {
  if (column !== 'missing') return column
  try {
    await putRange(g, token, sheetId, `${TAB}!${name}1`, [[SHEET_HEADER[name === NOTE_COL ? FIXED_COLS : FIXED_COLS + 1]]])
    return 'ours'
  } catch (e) {
    if (e instanceof GoogleError && e.status === 400) return 'taken'
    throw e
  }
}

/** USER_ENTERED: real dates/times/numbers; free text is apostrophe-prefixed by sheetRow, so it stays text.
 *  https://developers.google.com/sheets/api/reference/rest/v4/spreadsheets.values/update */
async function putRange(g: GoogleDeps, token: string, sheetId: string, range: string, values: Cells[]) {
  await json(await g.fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`, {
    method: 'PUT', headers: auth(token), body: JSON.stringify({ range, values }),
  }))
}

/** One read: every booking id (column A, in row order) and whether columns P and Q are ours, still empty, or used by the host.
 *  All of row 1, because asking for a column that was deleted is an error.
 *  https://developers.google.com/sheets/api/reference/rest/v4/spreadsheets.values/batchGet */
async function look(g: GoogleDeps, token: string, sheetId: string): Promise<{ ids: string[]; notes: Column; answers: Column }> {
  const q = [`${TAB}!A:A`, `${TAB}!1:1`].map((r) => `ranges=${encodeURIComponent(r)}`).join('&')
  const r = await json(await g.fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values:batchGet?${q}`, { headers: auth(token) }))
  const [a, p] = (r.valueRanges ?? []) as { values?: string[][] }[]
  const [note, answers] = [0, 1].map((i): Column => { const title = p?.values?.[0]?.[FIXED_COLS + i]; return title === SHEET_HEADER[FIXED_COLS + i] ? 'ours' : title ? 'taken' : 'missing' })
  return { ids: (a?.values ?? []).map((row) => row[0] ?? ''), notes: note, answers }
}
/** Row number (1-based) of a booking, or null. */
async function rowOf(g: GoogleDeps, token: string, sheetId: string, bookingId: string): Promise<number | null> {
  const i = (await look(g, token, sheetId)).ids.indexOf(bookingId)
  return i >= 0 ? i + 1 : null
}

/** Write a booking's row: update it if it is there (columns A-O; answers never change), otherwise append it.
 *  https://developers.google.com/sheets/api/reference/rest/v4/spreadsheets.values/append */
export async function upsertSheetRow(g: GoogleDeps, token: string, sheetId: string, row: string[]): Promise<void> {
  const { ids, answers } = await look(g, token, sheetId)
  const n = ids.indexOf(row[0].replace(/^'/, '')) + 1
  if (n) return putRange(g, token, sheetId, `${TAB}!A${n}`, [row.slice(0, FIXED_COLS)])
  if (row[FIXED_COLS + 1] && await titled(g, token, sheetId, ANSWERS_COL, answers) === 'taken') row = row.slice(0, FIXED_COLS)
  await appendSheetRows(g, token, sheetId, [row])
}

/** Several rows at once (the one-time copy of past bookings). */
export async function appendSheetRows(g: GoogleDeps, token: string, sheetId: string, rows: Cells[]): Promise<void> {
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
