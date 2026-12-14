// Google APIs used by Avasara, with fetch injected (tests use a fake; Deno uses the real one).
// Scopes (narrowest that work): calendar.freebusy (availability only) + calendar.events.owned (events on calendars
// the host owns). https://developers.google.com/calendar/api/auth
import type { TimeRange } from './core/types.ts'

export const CALENDAR_SCOPES = ['https://www.googleapis.com/auth/calendar.freebusy', 'https://www.googleapis.com/auth/calendar.events.owned']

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

/** Busy blocks on the host's primary calendar (no titles or details). https://developers.google.com/calendar/api/v3/reference/freebusy/query */
export async function busy(g: GoogleDeps, token: string, from: Date, to: Date): Promise<TimeRange[]> {
  const r = await json(await g.fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
    method: 'POST', headers: auth(token), body: JSON.stringify({ timeMin: from.toISOString(), timeMax: to.toISOString(), items: [{ id: 'primary' }] }),
  }))
  const cal = r?.calendars?.primary
  if (cal?.errors?.length) throw new GoogleError(`freeBusy: ${cal.errors[0]?.reason ?? 'error'}`, 502)
  return (cal?.busy ?? []).map((b: { start: string; end: string }) => ({ start: new Date(b.start), end: new Date(b.end) }))
}

export interface NewEvent { requestId: string; summary: string; description: string; start: Date; end: Date; guestEmail: string; guestName: string }

/** Event with a Google Meet link; Google emails the guest the invite (sendUpdates=all).
 *  https://developers.google.com/calendar/api/v3/reference/events/insert  ·  https://developers.google.com/calendar/api/guides/create-events */
export async function createEvent(g: GoogleDeps, token: string, e: NewEvent): Promise<{ id: string; meetUrl: string | null }> {
  const url = 'https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1&sendUpdates=all'
  const r = await json(await g.fetch(url, {
    method: 'POST', headers: auth(token), body: JSON.stringify({
      summary: e.summary, description: e.description,
      start: { dateTime: e.start.toISOString() }, end: { dateTime: e.end.toISOString() },
      attendees: [{ email: e.guestEmail, displayName: e.guestName }],
      conferenceData: { createRequest: { requestId: e.requestId, conferenceSolutionKey: { type: 'hangoutsMeet' } } },
      reminders: { useDefault: true },
    }),
  }))
  return { id: String(r.id), meetUrl: meetUrlOf(r) }
}

/** Move an event; Google tells the guest. https://developers.google.com/calendar/api/v3/reference/events/patch */
export async function moveEvent(g: GoogleDeps, token: string, eventId: string, start: Date, end: Date): Promise<void> {
  await json(await g.fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}?sendUpdates=all`, {
    method: 'PATCH', headers: auth(token), body: JSON.stringify({ start: { dateTime: start.toISOString() }, end: { dateTime: end.toISOString() } }),
  }))
}

/** Cancel an event; Google tells the guest. Already gone (404/410) counts as done.
 *  https://developers.google.com/calendar/api/v3/reference/events/delete */
export async function cancelEvent(g: GoogleDeps, token: string, eventId: string): Promise<void> {
  const res = await g.fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}?sendUpdates=all`, { method: 'DELETE', headers: auth(token) })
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
