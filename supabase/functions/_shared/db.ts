// Deno only (Supabase Edge Functions): the Db interface from booking-api.ts, backed by the service role.
// The server key comes from the function's environment, never from the browser or git.
// Keys: https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys
// Embedded filters: https://supabase.com/docs/reference/javascript/using-filters
import { createClient } from 'npm:@supabase/supabase-js@2'
import type { BookingRecord, Calendars, Db, Sheets, SheetSink } from './booking-api.ts'
import type { AttendingDeps } from './attending-api.ts'
import type { BookingQuery } from './public-api.ts'
import type { CleanEvent } from './track-api.ts'
import { ONLINE_LINK } from './core/model.ts'
import type { ConnectDeps } from './connect-api.ts'
import type { HostDeps } from './host-api.ts'
import { decrypt, importKey } from './crypto.ts'
import { keyedHash, makeGuard, visitorAddress, type Guard } from './guard.ts'
import { accessToken, APP_CALENDAR_SCOPES, appendSheetRows, busy, CALENDAR_SCOPES, cancelEvent, createCalendar, createEvent, GoogleNotFound, GoogleRevoked, moveEvent, sendMail, setSheetNote, setSheetStatus, SHEET_SCOPE, upsertSheetRow, type GoogleDeps } from './google.ts'
import { hostMail, mimeRaw, type HostMailEvent } from './host-mail.ts'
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

const EVENT_COLS = 'id,host_id,slug,title,description,meeting,duration_min,interval_min,buffer_before_min,buffer_after_min,min_notice_min,window_days,daily_cap,active,created_at'
const HOST = `id,handle,name,headline,time_zone,place,role,created_at,event_types(${EVENT_COLS}),availability_weekly(host_id,weekday,start_min,end_min),availability_overrides(host_id,day,start_min,end_min),bookings(id,start_utc,end_utc,status)`
const BOOKING = 'id,host_id,event_type_id,guest_name,guest_email,guest_phone,notes,start_utc,end_utc,status,source,manage_token_hash,google_event_id,google_calendar_id,meet_url,created_at'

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
    const { data, error } = await sb.from('bookings').select(BOOKING).eq('id', id).maybeSingle()
    if (error) throw error
    return data as BookingRecord | null
  },
  async meetingDetails(eventTypeId) {
    const { data, error } = await sb.from('meeting_details').select('join_link,invite_note').eq('event_type_id', eventTypeId).maybeSingle()
    if (error) throw error
    return data
  },
  async insertBooking(row) {
    const { error } = await sb.from('bookings').insert(row)
    if (error) throw error // { code: '23P01' } on overlap
  },
  async updateBooking(id, patch) {
    const { error } = await sb.from('bookings').update(patch).eq('id', id)
    if (error) throw error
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
    let f = sb.from('bookings').select(BOOKING).eq('host_id', hostId).neq('status', 'failed').gte('start_utc', q.from.toISOString()).lt('start_utc', q.to.toISOString())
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
  ? { clientId: Deno.env.get('GOOGLE_CLIENT_ID')!, clientSecret: Deno.env.get('GOOGLE_CLIENT_SECRET')!, fetch: (...a) => fetch(...a) }
  : null
const keyP: Promise<CryptoKey> | null = Deno.env.get('TOKEN_ENCRYPTION_KEY') ? importKey(Deno.env.get('TOKEN_ENCRYPTION_KEY')!) : null

/** The host's calendar for this request: decrypt the stored refresh token, get a short-lived access token.
 *  A removed grant marks the connection 'broken' (Home asks the host to reconnect) and booking carries on without it. */
export function calendars(): Calendars {
  return {
    async forHost(hostId) {
      if (!googleCfg || !keyP) return null
      // The host's mode decides where events go: their main calendar, or the Avasara calendar (owner's switch, 0013).
      const { data: p } = await sb.from('profiles').select('calendar_mode,avasara_calendar_id,time_zone').eq('id', hostId).maybeSingle()
      const own = p?.calendar_mode === 'avasara'
      const g = await googleFor(hostId, own ? APP_CALENDAR_SCOPES : CALENDAR_SCOPES)
      if (!g) return null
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
        return { ...(await g.use(() => createEvent(googleCfg, at, { ...e, hostEmail: g.email ?? undefined }, id))), calendarId: id }
      }
      return {
        busy: (from, to) => g.use(() => busy(googleCfg, at, from, to, calId ? [calId] : [])),
        create: async (e) => {
          if (!own) return { ...(await g.use(() => createEvent(googleCfg, at, e))), calendarId: null }
          try { return await createOwn(e, false) } catch (err) {
            if (!(err instanceof GoogleNotFound)) throw err
            return createOwn(e, true) // the Avasara calendar was deleted: make a new one and book there
          }
        },
        move: (id, start, end, calendarId) => g.use(() => moveEvent(googleCfg, at, id, start, end, calendarId ?? 'primary')),
        cancel: (id, calendarId) => g.use(() => cancelEvent(googleCfg, at, id, calendarId ?? 'primary')),
      }
    },
    // updated_at is set when the connection is marked broken (googleFor below); a reconnect makes it 'ok' again.
    async brokenSince(hostId) {
      const { data, error } = await sb.from('google_tokens').select('status,updated_at').eq('host_id', hostId).maybeSingle()
      if (error) throw error
      return data?.status === 'broken' ? new Date(data.updated_at) : null
    },
  }
}

const tokens = tokenCache()

/** A short-lived access token for a host whose Google connection is healthy and includes `scopes`.
 *  A removed grant marks the connection 'broken' (Home asks to reconnect). */
async function googleFor(hostId: string, scopes: string[]): Promise<{ at: string; sheetId: string | null; email: string | null; use: <T>(call: () => Promise<T>) => Promise<T> } | null> {
  if (!googleCfg || !keyP) return null
  const { data } = await sb.from('google_tokens').select('enc_refresh,status,scopes,sheet_id,google_email').eq('host_id', hostId).maybeSingle()
  if (!data || data.status !== 'ok' || !scopes.every((s) => String(data.scopes).includes(s))) return null
  try {
    const grant = String(data.enc_refresh)
    return {
      at: await tokens.get(grant, async () => accessToken(googleCfg, await decrypt(await keyP, grant))),
      sheetId: data.sheet_id,
      email: data.google_email ?? null,
      // Google refused the remembered token (access removed): forget it, so the next request asks again and, if the
      // grant is gone, marks the connection broken.
      use: async (call) => { try { return await call() } catch (e) { if (e instanceof GoogleRevoked) tokens.drop(grant); throw e } },
    }
  } catch (e) {
    if (e instanceof GoogleRevoked) {
      // Only the request that flips it to broken sends the email, so the host gets it once.
      const { data: flipped } = await sb.from('google_tokens').update({ status: 'broken', updated_at: new Date().toISOString() }).eq('host_id', hostId).eq('status', 'ok').select('host_id')
      if (flipped?.length) later('mail-broken', () => emailHost(hostId, { kind: 'calendar-broken' }))
    }
    throw e
  }
}

/** Emails the host from their own Gmail, to themselves, when booking emails are on (table google_mail, own key).
 *  Google refusing the key marks it broken; Home then asks to turn emails on again. */
async function emailHost(hostId: string, e: HostMailEvent): Promise<void> {
  if (!googleCfg || !keyP) return
  const { data } = await sb.from('google_mail').select('enc_refresh,google_email,notify,status').eq('host_id', hostId).maybeSingle()
  if (!data || !data.notify || data.status !== 'ok') return
  const grant = String(data.enc_refresh)
  const m = hostMail(e, SITE_URL)
  try {
    const at = await tokens.get(grant, async () => accessToken(googleCfg, await decrypt(await keyP, grant)))
    await sendMail(googleCfg, at, mimeRaw(String(data.google_email), m.subject, m.text))
  } catch (err) {
    if (err instanceof GoogleRevoked) {
      tokens.drop(grant)
      await sb.from('google_mail').update({ status: 'broken', updated_at: new Date().toISOString() }).eq('host_id', hostId)
    }
    throw err
  }
}

/** Work that must not keep anyone waiting (the sheet). Up to 3 tries; the last failure is only logged.
 *  https://supabase.com/docs/guides/functions/background-tasks */
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined
function later(what: string, work: (attempt: number) => Promise<void>): void {
  const run = async () => {
    for (let i = 0; ; i++) {
      try { return await work(i) } catch (e) {
        if (i === 2 || e instanceof GoogleRevoked) return console.log(JSON.stringify({ background: what, failed: e instanceof Error ? e.name : 'error', tries: i + 1 }))
        await new Promise((r) => setTimeout(r, 1000 * 3 ** i))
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
    // After the answer, like the sheet; up to 3 tries (a revoked key stops at once).
    notify: async (hostId, kind, b) => later('mail', () => emailHost(hostId, { kind, b })),
  }
}

/** The host's "Avasara bookings" sheet itself, when turned on. */
const hostSheet: Sheets = {
    async forHost(hostId) {
      const g = await googleFor(hostId, [SHEET_SCOPE])
      if (!g?.sheetId) return null
      const sheetId = g.sheetId
      const { data: p } = await sb.from('profiles').select('time_zone').eq('id', hostId).maybeSingle()
      const tz = p?.time_zone ?? 'UTC'
      return {
        upsert: (b, isNew) => g.use(() => (isNew ? appendSheetRows(googleCfg!, g.at, sheetId, [sheetRow(b)]) : upsertSheetRow(googleCfg!, g.at, sheetId, sheetRow(b)))),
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
    decrypt: (value) => decrypt(key, value),
    async loadMail(hostId) {
      const { data } = await sb.from('google_mail').select('enc_refresh,google_email').eq('host_id', hostId).maybeSingle()
      return data ? { enc: String(data.enc_refresh), email: String(data.google_email) } : null
    },
    async saveMail(row) {
      const { error } = await sb.from('google_mail').upsert({ ...row, notify: true, status: 'ok', updated_at: new Date().toISOString() }, { onConflict: 'host_id' })
      if (error) throw error
    },
    async setMailNotify(hostId, on) {
      const { error } = await sb.from('google_mail').update({ notify: on, updated_at: new Date().toISOString() }).eq('host_id', hostId)
      if (error) throw error
    },
    async calendarSetup(hostId) {
      const { data, error } = await sb.from('profiles').select('calendar_mode,avasara_calendar_id,time_zone').eq('id', hostId).maybeSingle()
      if (error) throw error
      return { mode: data?.calendar_mode === 'avasara' ? 'avasara' : 'primary', calendarId: data?.avasara_calendar_id ?? null, timeZone: data?.time_zone ?? 'UTC' }
    },
    async saveAvasaraCalendarId(hostId, calendarId) {
      const { error } = await sb.from('profiles').update({ avasara_calendar_id: calendarId }).eq('id', hostId)
      if (error) throw error
    },
    async deleteMail(hostId) {
      const { error } = await sb.from('google_mail').delete().eq('host_id', hostId)
      if (error) throw error
    },
    async getSheetId(hostId) {
      const { data } = await sb.from('google_tokens').select('sheet_id').eq('host_id', hostId).maybeSingle()
      return data?.sheet_id ?? null
    },
    async saveSheetId(hostId, sheetId) {
      const { error } = await sb.from('google_tokens').update({ sheet_id: sheetId, updated_at: new Date().toISOString() }).eq('host_id', hostId)
      if (error) throw error
    },
    async bookingsForSheet(hostId) {
      const { data: p } = await sb.from('profiles').select('time_zone').eq('id', hostId).maybeSingle()
      const { data } = await sb.from('bookings').select(`${BOOKING},event_types(title,meeting)`).eq('host_id', hostId).order('start_utc')
      const links = await apiDeps.joinLinks(hostId).catch(() => new Map<string, string>())
      const { data: notes } = await sb.from('booking_notes').select('booking_id,body').eq('host_id', hostId)
      const noteOf = new Map((notes ?? []).map((n: { booking_id: string; body: string }) => [n.booking_id, n.body]))
      // deno-lint-ignore no-explicit-any
      return (data ?? []).map((b: any) => ({
        id: b.id, status: b.status, start: b.start_utc, end: b.end_utc, timeZone: p?.time_zone ?? 'UTC', meeting: b.event_types?.title ?? '',
        guestName: b.guest_name, guestEmail: b.guest_email, guestPhone: b.guest_phone, notes: b.notes,
        meetUrl: b.meet_url ?? (b.event_types?.meeting === ONLINE_LINK ? links.get(b.event_type_id) ?? null : null), hostNote: noteOf.get(b.id) ?? '',
        source: b.source, createdAt: b.created_at, updatedAt: new Date().toISOString(),
      }))
    },
  }
}

/** Dependencies of the host-actions function. */
export function hostDeps(cals: Calendars, log: HostDeps['log']): HostDeps {
  return {
    async userFromJwt(jwt) {
      const { data, error } = await sb.auth.getUser(jwt)
      return error ? null : data.user?.id ?? null
    },
    bookingById: (id) => db.bookingById(id),
    cancelBooking: (id) => db.updateBooking(id, { status: 'cancelled' }),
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

/** Dependencies of "I'm attending" (attending-api.ts). */
export function attendingDeps(req: Request, log: (line: Record<string, unknown>) => void): AttendingDeps {
  return {
    async confirmedEmail(jwt) {
      const { data, error } = await sb.auth.getUser(jwt)
      // Google has proven the address; without that confirmation it is only something typed.
      return error || !data.user?.email || !data.user.email_confirmed_at ? null : data.user.email
    },
    async bookingsFor(email, since, limit) {
      // ilike: capital letters don't matter. Its wildcards are escaped, so "_" in an address means "_"; an address with
      // "*" (PostgREST's own wildcard) falls back to an exact match. https://docs.postgrest.org/en/stable/references/api/tables_views.html#operators
      const q = sb.from('bookings').select('id,start_utc,end_utc,status,meet_url,google_event_id,event_type_id,event_types!bookings_event_type_id_fkey(slug,title,description,duration_min,meeting),profiles!bookings_host_id_fkey(name,handle,time_zone,place)')
      const { data, error } = await (email.includes('*') ? q.eq('guest_email', email) : q.ilike('guest_email', email.replace(/[\\%_]/g, '\\$&')))
        .gte('start_utc', since.toISOString()).order('start_utc').limit(limit)
      if (error) throw error
      // deno-lint-ignore no-explicit-any
      const rows = (data ?? []) as any[]
      const own = rows.filter((r) => r.event_types?.meeting === ONLINE_LINK && r.status !== 'cancelled').map((r) => r.event_type_id)
      const links = own.length ? (await sb.from('meeting_details').select('event_type_id,join_link').in('event_type_id', own)).data ?? [] : []
      const linkOf = new Map(links.map((l: { event_type_id: string; join_link: string | null }) => [l.event_type_id, l.join_link]))
      return rows.filter((r) => r.event_types && r.profiles).map((r) => ({ ...r, meeting: { ...r.event_types, join_link: linkOf.get(r.event_type_id) ?? null }, host: r.profiles }))
    },
    db, clock: { now: () => new Date(), site: SITE_URL }, calendars: calendars(), sheets: sheets(), guard: guardFor(req, log), log,
  }
}
