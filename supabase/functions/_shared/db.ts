// Deno only (Supabase Edge Functions): the Db interface from booking-api.ts, backed by the service role.
// The server key comes from the function's environment, never from the browser or git.
// Keys: https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys
// Embedded filters: https://supabase.com/docs/reference/javascript/using-filters
// Exact version, the same as in pnpm-lock.yaml: change both together (pinned.test.ts).
import { createClient } from 'npm:@supabase/supabase-js@2.121.0'
import type { AccountDeps } from './account-api.ts'
import type { BookingRecord, Calendars, Db, Sheets, SheetSink } from './booking-api.ts'
import type { AttendingDeps } from './attending-api.ts'
import type { BookingQuery } from './public-api.ts'
import type { CleanEvent } from './track-api.ts'
import { IN_PERSON, usesOwnLink } from './core/model.ts'
import type { ComingLinkDeps } from './coming-api.ts'
import type { ConnectDeps } from './connect-api.ts'
import type { HostDeps, RemovedDeps } from './host-api.ts'
import { notifier, type PushDeps } from './push-api.ts'
import { readVapidKey, sendPush } from './web-push.ts'
import { decrypt, importKey } from './crypto.ts'
import { keyedHash, makeGuard, visitorAddress, type Guard } from './guard.ts'
import { googleKeys, googlePerson } from './google-id.ts'
import { accessToken, APP_CALENDAR_SCOPES, appendSheetRows, appSecretOk, busy, CALENDAR_SCOPES, cancelEvent, createCalendar, createEvent, eventDeleted, GoogleError, GoogleNotFound, GoogleRevoked, GoogleSetup, moveEvent, revoke, setSheetNote, setSheetStatus, SHEET_SCOPE, upsertSheetRow, withLimit, type GoogleDeps } from './google.ts'
import { localParts, sheetRow, statusLabel } from './sheet-row.ts'
import { tokenCache } from './token-cache.ts'
import type { HostData } from './core/scheduling.ts'

/** New secret key (SUPABASE_SECRET_KEYS JSON, "default") first; the legacy service_role key as a fallback. */
function serverKey(): string {
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS')
  if (keys) {
    try {
      const k = JSON.parse(keys).default
      if (typeof k === 'string' && k) return k
    } catch { /* fall through */ }
  }
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (legacy) return legacy
  throw new Error('No server key in the function environment')
}

export const sb = createClient(Deno.env.get('SUPABASE_URL')!, serverKey(), {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
})

/** Where guests open their private link. Set SITE_URL on your own installation. */
export const SITE_URL = (Deno.env.get('SITE_URL') ?? 'https://bookavasara.pages.dev').replace(/\/+$/, '')

// Whole rows: a column a newer migration adds is simply there once it has been run. What guests get is a fixed list (publicType).
const HOST = `id,handle,name,headline,time_zone,place,role,created_at,event_types(*),availability_weekly(host_id,weekday,start_min,end_min),availability_overrides(host_id,day,start_min,end_min),bookings(id,event_type_id,start_utc,end_utc,status,created_at)`

// deno-lint-ignore no-explicit-any
function toHostData(r: any): HostData {
  const { event_types, availability_weekly, availability_overrides, bookings, ...profile } = r
  return { profile, eventTypes: event_types ?? [], weekly: availability_weekly ?? [], overrides: availability_overrides ?? [], bookings: bookings ?? [] }
}

/** One request: the host, their setup, and only the bookings that can still block time. */
async function host(column: 'handle' | 'id', value: string, since: Date): Promise<HostData | null> {
  const { data, error } = await sb.from('profiles').select(HOST).eq(column, value)
    .gt('bookings.end_utc', since.toISOString()).in('bookings.status', ['pending', 'confirmed']).maybeSingle()
  if (error) throw error
  return data ? toHostData(data) : null
}

export const db: Db = {
  hostByHandle: (handle, since) => host('handle', handle, since),
  hostById: (id, since) => host('id', id, since),
  async bookingById(id) {
    const { data, error } = await sb.from('bookings').select('*').eq('id', id).maybeSingle()
    if (error) throw error
    return data as BookingRecord | null
  },
  async meetingDetails(eventTypeId) {
    const { data, error } = await sb.from('meeting_details').select('*').eq('event_type_id', eventTypeId).maybeSingle()
    if (error) throw error
    return data
  },
  async insertBooking(row) {
    const { error } = await sb.from('bookings').insert(row)
    if (error) throw error // { code: '23P01' } on overlap
  },
  async updateBooking(id, patch, still) {
    const q = sb.from('bookings').update(patch).eq('id', id)
    const { data, error } = await (still ? q.eq('status', still.status).eq('start_utc', still.start_utc).select('id') : q)
    if (error) throw error
    return !still || !!data?.length
  },
}

// ---------------- Abuse limits and bot check (guard.ts) ----------------
/** https://supabase.com/docs/reference/javascript/rpc */
async function take(keys: string[], limits: number[], seconds: number[]): Promise<number> {
  const { data, error } = await sb.rpc('take_limits', { p_keys: keys, p_limits: limits, p_seconds: seconds })
  if (error) throw error
  return Number(data)
}

export const guardFor = (req: Request, log: (line: Record<string, unknown>) => void): Guard => makeGuard({
  address: visitorAddress(req.headers),
  hash: (v) => keyedHash(`rate-limits|${serverKey()}`, v),
  take,
  botSecret: Deno.env.get('TURNSTILE_SECRET_KEY')?.trim(),
  fetch: (...a) => fetch(...a),
  log,
})

/** Anonymous product events (track-api.ts). */
export async function saveEvents(session: string, width: string, events: CleanEvent[]): Promise<void> {
  const { error } = await sb.rpc('add_events', { p_session: session, p_width: width, p_events: events })
  if (error) throw error
}

/** The public API (public-api.ts): whose key, and the host's bookings. */
export const apiDeps = {
  async keyOwner(hash: string) {
    const { data, error } = await sb.rpc('use_api_key', { p_hash: hash })
    if (error) throw error
    const k = data?.[0]
    return k ? { keyId: String(k.key_id), hostId: String(k.host_id), scope: k.scope as 'read' | 'full' } : null
  },
  async listBookings(hostId: string, q: BookingQuery) {
    let f = sb.from('bookings').select('*').eq('host_id', hostId).neq('status', 'failed').gte('start_utc', q.from.toISOString()).lt('start_utc', q.to.toISOString())
    if (q.status) f = f.eq('status', q.status)
    const { data, error } = await f.order('start_utc').limit(q.limit)
    if (error) throw error
    return (data ?? []) as BookingRecord[]
  },
  async joinLinks(hostId: string) {
    const { data, error } = await sb.from('meeting_details').select('event_type_id,join_link').eq('host_id', hostId).not('join_link', 'is', null)
    if (error) throw error
    return new Map((data ?? []).map((d: { event_type_id: string; join_link: string }) => [d.event_type_id, d.join_link]))
  },
}

/** For the health check: is each protection switched on? (No counters are written.) */
export const protection = async () => ({
  limits: await take([], [], []).then(() => 'on' as const, () => 'off' as const),
  botCheck: Deno.env.get('TURNSTILE_SECRET_KEY')?.trim() ? 'on' as const : 'off' as const,
})

/** For the health check: when each broken Google connection broke (updated_at is set when it is marked broken).
 *  Only the times are read, no ids. https://supabase.com/docs/reference/javascript/select */
export const brokenCalendars = async () => {
  const { data, error } = await sb.from('google_tokens').select('updated_at').eq('status', 'broken').limit(1000)
  if (error) throw error
  return (data ?? []).map((r: { updated_at: string }) => new Date(r.updated_at))
}

// ---------------- Google Calendar (only when the three secrets are set) ----------------
const googleCfg: GoogleDeps | null = Deno.env.get('GOOGLE_CLIENT_ID') && Deno.env.get('GOOGLE_CLIENT_SECRET')
  ? { clientId: Deno.env.get('GOOGLE_CLIENT_ID')!, clientSecret: Deno.env.get('GOOGLE_CLIENT_SECRET')!, fetch: withLimit((...a) => fetch(...a)) }
  : null
const keyOf = googleKeys((...a) => fetch(...a))
/** A guest's Google sign-in (google-id.ts). Only the public client ID is needed. */
export function guestGoogle(credential: string) {
  const clientId = Deno.env.get('GOOGLE_CLIENT_ID')
  if (!clientId) throw new Error('GOOGLE_CLIENT_ID is not set')
  return googlePerson(credential, clientId, keyOf)
}
let setupCheck: { at: number; ok: Promise<boolean | undefined> } | null = null
/** For the health check: does Google accept our app secret? Remembered for 5 minutes, so the public page can't flood Google. */
export async function googleSetup(): Promise<boolean | undefined> {
  if (!googleCfg) return undefined
  if (!setupCheck || Date.now() - setupCheck.at > 5 * 60_000) setupCheck = { at: Date.now(), ok: appSecretOk(googleCfg) }
  return setupCheck.ok
}
const keyP: Promise<CryptoKey> | null = Deno.env.get('TOKEN_ENCRYPTION_KEY') ? importKey(Deno.env.get('TOKEN_ENCRYPTION_KEY')!) : null

/** The host's calendar for this request: decrypt the stored refresh token, get a short-lived access token.
 *  A removed grant marks the connection 'broken' (Home asks the host to reconnect) and booking carries on without it. */
export function calendars(): Calendars {
  return {
    async forHost(hostId) {
      if (!googleCfg || !keyP) return null
      // The host's mode decides where events go: their main calendar, or the Avasara calendar (owner's switch, 0013).
      // Reminder columns come with migration 0014; until it is run, read the profile without them (defaults apply).
      let { data: p, error: pe } = await sb.from('profiles').select('calendar_mode,avasara_calendar_id,time_zone,remind_email_min,remind_popup_min').eq('id', hostId).maybeSingle()
      if (pe) ({ data: p, error: pe } = await sb.from('profiles').select('calendar_mode,avasara_calendar_id,time_zone').eq('id', hostId).maybeSingle())
      if (pe) throw pe // not the same as "not connected": the caller tries again later
      // A host moved to the Avasara calendar (0014) who hasn't reconnected yet still holds only the old permission: keep
      // booking on their main calendar until they do, so guests never lose the busy-time check.
      let own = p?.calendar_mode === 'avasara'
      let g = await googleFor(hostId, own ? APP_CALENDAR_SCOPES : CALENDAR_SCOPES)
      if (!g && own) { g = await googleFor(hostId, CALENDAR_SCOPES); own = false }
      if (!g) return null
      // The host's reminder choices (My Home); before 0014 the columns don't exist and the defaults apply.
      const reminders = p && 'remind_email_min' in p ? { email: p.remind_email_min ?? null, popup: p.remind_popup_min ?? null } : undefined
      const at = g.at
      let calId: string | null = own ? p?.avasara_calendar_id ?? null : null
      // Made the first time it is needed, and again if the host deleted it. Kept on the profile, so a reconnect reuses it.
      const ownCalendar = async (fresh: boolean) => {
        if (calId && !fresh) return calId
        calId = await g.use(() => createCalendar(googleCfg, at, p?.time_zone ?? 'UTC'))
        const { error } = await sb.from('profiles').update({ avasara_calendar_id: calId }).eq('id', hostId)
        if (error) throw error
        return calId
      }
      const createOwn = async (e: Parameters<typeof createEvent>[2], fresh: boolean) => {
        const id = await ownCalendar(fresh)
        // The host is a guest on their own booking, so it also shows on their main calendar (Google emails no one who created the event).
        return { ...(await g.use(() => createEvent(googleCfg, at, { ...e, hostEmail: g.email ?? undefined, reminders }, id))), calendarId: id }
      }
      return {
        busy: (from, to) => g.use(() => busy(googleCfg, at, from, to, [...(calId ? [calId] : []), ...g.busyToo])),
        create: async (e) => {
          if (!own) return { ...(await g.use(() => createEvent(googleCfg, at, { ...e, reminders }))), calendarId: null }
          try { return await createOwn(e, false) } catch (err) {
            if (!(err instanceof GoogleNotFound)) throw err
            return createOwn(e, true) // the Avasara calendar was deleted: make a new one and book there
          }
        },
        move: async (id, start, end, calendarId) => {
          try { await g.use(() => moveEvent(googleCfg, at, id, start, end, calendarId ?? 'primary')) } catch (e) {
            // An old event on the main calendar, and a permission that only covers the Avasara one: "not found" can mean
            // "not allowed to see it", so it is not made again (the guest would have two). Left at the old time, and logged.
            if (own && !calendarId && e instanceof GoogleNotFound) throw new GoogleError('main calendar out of reach', 404)
            throw e
          }
        },
        cancel: async (id, calendarId = calId) => {
          const r = await g.use(() => cancelEvent(googleCfg, at, id, calendarId ?? 'primary'))
          if (r === 'unseen' && calendarId && calendarId !== calId) throw new GoogleError('calendar out of reach', 404)
          return r === 'unseen' ? 'gone' : r
        },
        deleted: (id, calendarId) => g.use(() => eventDeleted(googleCfg, at, id, calendarId ?? 'primary')),
      }
    },
    // updated_at is set when the connection is marked broken (googleFor below); a reconnect makes it 'ok' again.
    async brokenSince(hostId) {
      const { data, error } = await sb.from('google_tokens').select('status,updated_at').eq('host_id', hostId).maybeSingle()
      if (error) throw error
      return data?.status === 'broken' ? new Date(data.updated_at) : null
    },
    // Google asks for growing waits between tries: https://developers.google.com/workspace/calendar/api/guides/errors
    later: (what, work) => later(`calendar-${what}`, work, [2_000, 10_000, 30_000]),
  }
}

const tokens = tokenCache()

/** A short-lived access token for a host whose Google connection is healthy and includes `scopes`.
 *  A removed grant marks the connection 'broken' (Home asks to reconnect). */
async function googleFor(hostId: string, scopes: string[]): Promise<{ at: string; sheetId: string | null; email: string | null; busyToo: string[]; use: <T>(call: () => Promise<T>) => Promise<T> } | null> {
  if (!googleCfg || !keyP) return null
  const { data, error } = await sb.from('google_tokens').select('*').eq('host_id', hostId).maybeSingle() // whole row: busy_calendars comes with 0017
  if (error) throw error
  if (!data || data.status !== 'ok' || !scopes.every((s) => String(data.scopes).includes(s))) return null
  try {
    const grant = String(data.enc_refresh)
    return {
      at: await tokens.get(grant, async () => accessToken(googleCfg, await decrypt(await keyP, grant))),
      sheetId: data.sheet_id,
      email: data.google_email ?? null,
      busyToo: data.busy_calendars ?? [],
      // Google refused the remembered token (access removed): forget it, so the next request asks again and, if the
      // grant is gone, marks the connection broken.
      use: async (call) => { try { return await call() } catch (e) { if (e instanceof GoogleRevoked) tokens.drop(grant); throw e } },
    }
  } catch (e) {
    if (e instanceof GoogleRevoked) await markBroken(hostId)
    // Our own fault, so the host's connection is left alone: it works again as soon as the secret is right.
    if (e instanceof GoogleSetup) console.error(JSON.stringify({ google: 'our-app-secret-refused', error: e.message }))
    throw e
  }
}
/** My Home shows it, the health check alerts the owner, and booking pauses after 48 hours (counted from updated_at). */
async function markBroken(hostId: string) {
  await sb.from('google_tokens').update({ status: 'broken', updated_at: new Date().toISOString() }).eq('host_id', hostId).eq('status', 'ok')
}

/** Work that must not keep anyone waiting (the sheet, or a calendar change Google missed). One try after each wait; the last
 *  failure is only logged. Supabase stops a function after 150 seconds on the free plan, background work included.
 *  https://supabase.com/docs/guides/functions/background-tasks */
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined
function later(what: string, work: (attempt: number) => Promise<void>, waits = [0, 1_000, 3_000]): void {
  const run = async () => {
    for (const [i, wait] of waits.entries()) {
      await new Promise((r) => setTimeout(r, wait))
      try { return await work(i) } catch (e) {
        if (i === waits.length - 1) console.log(JSON.stringify({ background: what, failed: e instanceof Error ? e.name : 'error', tries: i + 1 }))
      }
    }
  }
  const p = run()
  if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(p)
}

/** The host's sheet, written after the answer has gone out: guests and hosts never wait for Google Sheets. */
export function sheets(): Sheets {
  return {
    async forHost(hostId) {
      const write = (what: string, f: (s: SheetSink, attempt: number) => Promise<void>) => later(what, async (i) => {
        const s = await hostSheet.forHost(hostId)
        if (s) await f(s, i)
      })
      return {
        // A second try looks for the row first: the first may have written it before failing.
        upsert: async (b, isNew) => write('sheet', (s, i) => s.upsert(b, isNew && i === 0)),
        setStatus: async (id, status) => write('sheet-status', (s) => s.setStatus(id, status)),
        setNote: async (id, note) => write('sheet-note', async (s) => { await s.setNote?.(id, note) }),
      }
    },
    // After the answer, and one more try after 5 seconds for the devices that asked for it.
    notify: notifier(devices, (work) => later('push', work, [0, 5_000])),
  }
}

/** The host's alert devices (0015), and sending to them (push-api.ts). */
const devices: Omit<PushDeps, 'userFromJwt'> = {
  key: () => readVapidKey(Deno.env.get('VAPID_KEY')),
  async devices(hostId) {
    const { data, error } = await sb.from('push_devices').select('id,endpoint,p256dh,auth').eq('host_id', hostId).order('created_at', { ascending: false })
    if (error) throw error
    return data ?? []
  },
  async save(hostId, device) {
    const { error } = await sb.from('push_devices').upsert({ ...device, host_id: hostId, created_at: new Date().toISOString() }, { onConflict: 'endpoint' })
    if (error) throw error
  },
  // By id: a filter lands in the log of addresses, and the endpoint is a key to that phone.
  async remove(hostId, ids) {
    const { error } = await sb.from('push_devices').delete().eq('host_id', hostId).in('id', ids)
    if (error) throw error
  },
  send: (device, text, key) => sendPush(device, text, key, SITE_URL, fetch),
  log: (line) => console.log(JSON.stringify(line)),
}
export const pushDeps: PushDeps = { ...devices, userFromJwt: async (jwt) => {
  const { data, error } = await sb.auth.getUser(jwt)
  return error ? null : data.user?.id ?? null
} }

/** The host's "Avasara bookings" sheet itself, when turned on. */
const hostSheet: Sheets = {
    async forHost(hostId) {
      const g = await googleFor(hostId, [SHEET_SCOPE])
      if (!g?.sheetId) return null
      const sheetId = g.sheetId
      const { data: p } = await sb.from('profiles').select('time_zone').eq('id', hostId).maybeSingle()
      const tz = p?.time_zone ?? 'UTC'
      return {
        upsert: (b, isNew) => g.use(() => (isNew && !b.answers?.length ? appendSheetRows(googleCfg!, g.at, sheetId, [sheetRow(b)]) : upsertSheetRow(googleCfg!, g.at, sheetId, sheetRow(b)))),
        setNote: async (id, note) => { await g.use(() => setSheetNote(googleCfg!, g.at, sheetId, id, note)) },
        setStatus: (id, status) => {
          const u = localParts(new Date().toISOString(), tz)
          return g.use(() => setSheetStatus(googleCfg!, g.at, sheetId, id, statusLabel(status), `${u.date} ${u.time}`))
        },
      }
    },
}

/** Dependencies of the google-calendar function. Null when the secrets aren't set. */
export async function connectDeps(): Promise<ConnectDeps | null> {
  if (!googleCfg || !keyP) return null
  const key = await keyP
  return {
    google: googleCfg,
    key,
    async userFromJwt(jwt) {
      // https://supabase.com/docs/reference/javascript/auth-getuser
      const { data, error } = await sb.auth.getUser(jwt)
      return error ? null : data.user?.id ?? null
    },
    async saveToken(row) {
      const { error } = await sb.from('google_tokens').upsert({ ...row, status: 'ok', updated_at: new Date().toISOString() }, { onConflict: 'host_id' })
      if (error) throw error
    },
    async loadToken(hostId) {
      const { data } = await sb.from('google_tokens').select('enc_refresh').eq('host_id', hostId).maybeSingle()
      return data?.enc_refresh ?? null
    },
    async deleteToken(hostId) {
      const { error } = await sb.from('google_tokens').delete().eq('host_id', hostId)
      if (error) throw error
    },
    markBroken,
    decrypt: (value) => decrypt(key, value),
    async calendarSetup(hostId) {
      const { data, error } = await sb.from('profiles').select('calendar_mode,avasara_calendar_id,time_zone').eq('id', hostId).maybeSingle()
      if (error) throw error
      return { mode: data?.calendar_mode === 'avasara' ? 'avasara' : 'primary', calendarId: data?.avasara_calendar_id ?? null, timeZone: data?.time_zone ?? 'UTC' }
    },
    async saveAvasaraCalendarId(hostId, calendarId) {
      const { error } = await sb.from('profiles').update({ avasara_calendar_id: calendarId }).eq('id', hostId)
      if (error) throw error
    },
    async busyCalendars(hostId) {
      const { data, error } = await sb.from('google_tokens').select('*').eq('host_id', hostId).maybeSingle()
      if (error) throw error
      return data && { email: data.google_email ?? null, ids: data.busy_calendars }
    },
    async saveBusyCalendars(hostId, ids) {
      const { error } = await sb.from('google_tokens').update({ busy_calendars: ids }).eq('host_id', hostId) // not updated_at, as below
      if (error) throw error
    },
    async getSheetId(hostId) {
      const { data } = await sb.from('google_tokens').select('sheet_id').eq('host_id', hostId).maybeSingle()
      return data?.sheet_id ?? null
    },
    async saveSheetId(hostId, sheetId) {
      const { error } = await sb.from('google_tokens').update({ sheet_id: sheetId }).eq('host_id', hostId) // not updated_at: that is when the connection broke (brokenSince)
      if (error) throw error
    },
    async bookingsForSheet(hostId) {
      const { data: p } = await sb.from('profiles').select('time_zone').eq('id', hostId).maybeSingle()
      const { data } = await sb.from('bookings').select('*,event_types(title,meeting)').eq('host_id', hostId).order('start_utc')
      const links = await apiDeps.joinLinks(hostId).catch(() => new Map<string, string>())
      const { data: notes } = await sb.from('booking_notes').select('booking_id,body').eq('host_id', hostId)
      const noteOf = new Map((notes ?? []).map((n: { booking_id: string; body: string }) => [n.booking_id, n.body]))
      // deno-lint-ignore no-explicit-any
      return (data ?? []).map((b: any) => ({
        id: b.id, status: b.status, start: b.start_utc, end: b.end_utc, timeZone: p?.time_zone ?? 'UTC', meeting: b.event_types?.title ?? '',
        guestName: b.guest_name, guestEmail: b.guest_email, guestPhone: b.guest_phone, notes: b.notes,
        meetUrl: b.meet_url ?? (usesOwnLink(b.event_types?.meeting) ? links.get(b.event_type_id) ?? null : null), hostNote: noteOf.get(b.id) ?? '',
        source: b.source, createdAt: b.created_at, updatedAt: new Date().toISOString(), answers: b.answers,
      }))
    },
  }
}

/** Dependencies of the host-actions function. */
export function hostDeps(cals: Calendars, log: HostDeps['log']): HostDeps & RemovedDeps {
  return {
    async upcomingEvents(hostId) {
      // One call to Google each, so only the next 30; later ones are looked at when they come closer.
      const { data, error } = await sb.from('bookings').select('id,google_event_id,google_calendar_id').eq('host_id', hostId).eq('status', 'confirmed')
        .gt('end_utc', new Date().toISOString()).not('google_event_id', 'is', null).order('start_utc').limit(30)
      if (error) throw error
      return data ?? []
    },
    async userFromJwt(jwt) {
      const { data, error } = await sb.auth.getUser(jwt)
      return error ? null : data.user?.id ?? null
    },
    bookingById: (id) => db.bookingById(id),
    async cancelBooking(id) { await db.updateBooking(id, { status: 'cancelled' }) },
    async saveNote(hostId, bookingId, note) {
      const t = sb.from('booking_notes')
      const { error } = note ? await t.upsert({ booking_id: bookingId, host_id: hostId, body: note, updated_at: new Date().toISOString() }, { onConflict: 'booking_id' }) : await t.delete().eq('booking_id', bookingId)
      if (error) throw error
    },
    calendars: cals,
    sheets: sheets(),
    log,
  }
}

/** "Still coming?" links (coming-api.ts). A new server key ends the links already sent. */
export const comingToken = (bookingId: string) => keyedHash(`coming|${serverKey()}`, bookingId)
export const comingLinkDeps: ComingLinkDeps = {
  async userFromJwt(jwt) {
    const { data, error } = await sb.auth.getUser(jwt)
    return error ? null : data.user?.id ?? null
  },
  async bookingsOf(hostId, ids) {
    const { data, error } = await sb.from('bookings').select('*').eq('host_id', hostId).in('id', ids)
    if (error) throw error
    return data ?? []
  },
  token: comingToken,
  clock: { now: () => new Date(), site: SITE_URL },
}

/** Dependencies of "Delete my account" (account-api.ts). */
export function accountDeps(log: AccountDeps['log']): AccountDeps {
  return {
    log,
    calendar: (hostId) => calendars().forHost(hostId),
    async userFromJwt(jwt) {
      const { data, error } = await sb.auth.getUser(jwt)
      // The session is real, but its account is gone: https://supabase.com/docs/guides/auth/debugging/error-codes
      return error?.code === 'user_not_found' ? 'deleted' : data.user?.id ?? null
    },
    async linkName(hostId) {
      const { data, error } = await sb.from('profiles').select('handle').eq('id', hostId).maybeSingle()
      if (error) throw error
      return data?.handle ?? null
    },
    async openMeetings(hostId) {
      // https://supabase.com/docs/reference/javascript/select (count without rows)
      const { count, error } = await sb.from('bookings').select('id', { count: 'exact', head: true })
        .eq('host_id', hostId).in('status', ['pending', 'confirmed']).gt('end_utc', new Date().toISOString())
      if (error || count === null) throw error ?? new Error('no count')
      return count
    },
    async cancelledEvents(hostId) {
      const { data, error } = await sb.from('bookings').select('google_event_id,google_calendar_id')
        .eq('host_id', hostId).eq('status', 'cancelled').gt('end_utc', new Date().toISOString()).not('google_event_id', 'is', null)
      if (error) throw error
      return data ?? []
    },
    async loadToken(hostId) {
      const { data, error } = await sb.from('google_tokens').select('enc_refresh').eq('host_id', hostId).maybeSingle()
      if (error) throw error
      return data?.enc_refresh ?? null
    },
    revoke: async (token) => {
      try { return !!googleCfg && !!keyP && await revoke(googleCfg, await decrypt(await keyP, token)) } catch { return false }
    },
    async deleteToken(hostId) {
      const { error } = await sb.from('google_tokens').delete().eq('host_id', hostId)
      if (error) throw error
    },
    async deleteUser(hostId) {
      // One transaction: every table points back to the sign-in with "on delete cascade" (tested in schema.test.ts).
      // https://supabase.com/docs/reference/javascript/auth-admin-deleteuser
      const { error } = await sb.auth.admin.deleteUser(hostId)
      if (error && error.code !== 'user_not_found') throw error
    },
  }
}

/** Dependencies of "I'm attending" (attending-api.ts). */
export function attendingDeps(req: Request, log: (line: Record<string, unknown>) => void): AttendingDeps {
  return {
    async confirmedEmail(jwt) {
      const { data, error } = await sb.auth.getUser(jwt)
      // Google has proven the address; without that confirmation it is only something typed.
      return error || !data.user?.email || !data.user.email_confirmed_at ? null : data.user.email
    },
    async bookingsFor(email, since, limit) {
      const COLS = 'id,start_utc,end_utc,status,meet_url,google_event_id,event_type_id,event_types!bookings_event_type_id_fkey(slug,title,description,duration_min,meeting),profiles!bookings_host_id_fkey(name,handle,time_zone,place)'
      // The email goes in the request body, so it can't end up in a log of addresses. Embedding works on a function that
      // returns table rows: https://docs.postgrest.org/en/stable/references/api/resource_embedding.html
      let { data, error } = await sb.rpc('bookings_of_guest', { p_email: email }).select(COLS).gte('start_utc', since.toISOString()).order('start_utc').limit(limit)
      if (error?.code === 'PGRST202') { // migration 0015 not run yet: https://docs.postgrest.org/en/stable/references/errors.html
        // ilike: capital letters don't matter. Its wildcards are escaped, so "_" in an address means "_"; an address with
        // "*" (PostgREST's own wildcard) falls back to an exact match. https://docs.postgrest.org/en/stable/references/api/tables_views.html#operators
        const q = sb.from('bookings').select(COLS);
        ({ data, error } = await (email.includes('*') ? q.eq('guest_email', email) : q.ilike('guest_email', email.replace(/[\\%_]/g, '\\$&')))
          .gte('start_utc', since.toISOString()).order('start_utc').limit(limit))
      }
      if (error) throw error
      // deno-lint-ignore no-explicit-any
      const rows = (data ?? []) as any[]
      const own = rows.filter((r) => (usesOwnLink(r.event_types?.meeting) || r.event_types?.meeting === IN_PERSON) && r.status !== 'cancelled').map((r) => r.event_type_id)
      const details = own.length ? (await sb.from('meeting_details').select('*').in('event_type_id', own)).data ?? [] : []
      const of = new Map(details.map((l: { event_type_id: string; join_link: string | null; address?: string | null }) => [l.event_type_id, l]))
      return rows.filter((r) => r.event_types && r.profiles).map((r) => {
        const d = of.get(r.event_type_id)
        return { ...r, meeting: { ...r.event_types, join_link: usesOwnLink(r.event_types.meeting) ? d?.join_link ?? null : null, address: d?.address }, host: r.profiles }
      })
    },
    db, clock: { now: () => new Date(), site: SITE_URL }, calendars: calendars(), sheets: sheets(), guard: guardFor(req, log), log,
  }
}
