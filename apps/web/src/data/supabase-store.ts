// Cloud mode: the shared Supabase database. Same contract as LocalStore (store.ts).
// - The Supabase library loads on first use (dynamic import), so guests' first page stays small.
// - Security lives in the database: RLS + grants (0001/0002) decide what each call may touch;
//   multi-row saves are single-transaction functions (0003). This file never sends a host id it chose itself.
// - Guests never load the Supabase library: their calls are plain fetch to the server functions
//   slots / book / manage (supabase/functions), which hold the service role. Reads retry on
//   network loss; a booking is never retried automatically (it could otherwise be made twice).
// Docs: https://supabase.com/docs/reference/javascript/introduction
import type { SupabaseClient } from '@supabase/supabase-js'
import { AvasaraError, handleProblem, IN_PERSON, usesOwnLink, type EventType, type HostAccount, type PublicHost } from '@core/model.ts'
import type { Answer } from '@core/questions.ts'
import type { WeeklyHours } from '@core/types.ts'
import type { CloudConfig } from './config'
import { avaError, fail, MESSAGES } from './errors'
import {
  availabilityFromRows, eventTypeFromRow, eventTypeToRow, profileFromRow, saidYes, toMin,
  type EventTypeRow, type OverrideRow, type ProfileRow, type WeeklyRow,
} from './rows'
import { badDaysOff, badEventType, badHours, badProfile, badSetup, slugFor } from './rules'
import type { BookingReceipt, ComingBooking, DataStore, EventTypeInput, GuestBooking, GuestDetails, HostBooking, MyData, PageViews, ProfileInput, PushStatus, SetupInput } from './store'

/** One request for the whole host account (embedded via the foreign keys to profiles). */
const ACCOUNT_QUERY = 'id,handle,name,headline,time_zone,place,role,created_at,event_types(*),availability_weekly(host_id,weekday,start_min,end_min),availability_overrides(host_id,day,start_min,end_min)'

/** The host's own reminders on each new booking, minutes before; null = off. `undefined` from reminders(): not available yet. */
export interface Reminders { email: number | null; popup: number | null }
export interface CalendarStatus { connected: boolean; healthy: boolean; email?: string; calendar: boolean; sheetId?: string
  /** Where bookings go: the main calendar, or the Avasara calendar (owner's switch). */
  mode?: 'primary' | 'avasara'
  /** Calendars checked beside the main one. Undefined before migration 0017: the setting stays hidden. */
  busyCalendars?: number }
export interface CalendarList { calendars: { id: string; name: string; own: boolean }[]; chosen: string[]; account: string | null }
export interface ApiKey { id: string; name: string; scope: 'read' | 'full'; hint: string; createdAt: string; lastUsedAt: string | null }
type GuestView = Omit<GuestBooking, 'start' | 'end' | 'changeUntil'> & { start: string; end: string; changeUntil?: string }
/** The `slots` function's "page" answer (supabase/functions/_shared/booking-api.ts PageView). */
interface PageReply { profile: Omit<ProfileRow, 'role' | 'created_at'>; eventTypes: EventTypeRow[]; free: Record<string, string[]>; paused?: true }
const DAY = 86_400_000
/** How long one try may take, answer included. Changes get longer: giving up on one leaves the guest unsure it happened. */
const READ_MS = 10_000
const CHANGE_MS = 25_000
const FIRST_VIEW_MS = 60_000 // free times that came with the page are shown for up to a minute
/** The first call, sent by index.html before this code had loaded (vite.config.ts earlyPage). */
declare global { interface Window { __avasaraPage?: { handle: string; from: number; to: number; reply: Promise<Response> } } }
type AccountRow = ProfileRow & { event_types: EventTypeRow[]; availability_weekly: WeeklyRow[]; availability_overrides: OverrideRow[] }
interface PgError { code?: string; message?: string; status?: number }
/** A host's private words about one meeting type. `address`: missing before migration 0015. */
interface DetailsRow { event_type_id: string; join_link: string | null; invite_note: string | null; address?: string | null }
/** The function isn't there: its migration hasn't been run. https://docs.postgrest.org/en/stable/references/errors.html */
const notRunYet = (e: PgError | null) => e?.code === 'PGRST202' || e?.code === '42883'

/** What to do when private extras can't be read: go on without them, or (`complete`) fail. */
const unless = (complete: boolean) => (e: unknown): never[] => { if (complete) throw e; return [] }

/** Database / network error -> AVA code (docs/errors.md). Exported for tests. */
export function toAvaError(e: PgError | null | undefined, fallback = 'AVA-9001'): AvasaraError {
  const code = e?.code ?? ''
  if (code === '23505') return avaError('AVA-2004') // unique: link name taken
  if (code === '23514' || code === '22P02' || code === '22001') return avaError('AVA-2005') // check / bad input / too long
  if (code === '23P01') return avaError('AVA-3001') // bookings_no_overlap
  if (code === '42501' || code === 'PGRST301' || code === 'PGRST303' || e?.status === 401) return avaError('AVA-1001')
  if (/fetch|network|Failed to fetch/i.test(e?.message ?? '')) return avaError('AVA-9003')
  return avaError(fallback)
}

/** The account as the app sees it. Exported for tests. */
export function accountFromRow(r: AccountRow): HostAccount {
  const eventTypes = [...r.event_types].sort((a, b) => a.created_at.localeCompare(b.created_at)).map(eventTypeFromRow)
  const availability = availabilityFromRows(r.id, r.availability_weekly, r.availability_overrides)
  const setupComplete = !!r.handle && availability.weekly.length > 0 && eventTypes.some((e) => e.active)
  return { profile: profileFromRow(r), eventTypes, availability, setupComplete }
}

const hoursRows = (weekly: WeeklyHours[]) => weekly.map((w) => ({ weekday: w.weekday, start_min: toMin(w.start), end_min: toMin(w.end) }))
const browserTimeZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata' } catch { return 'Asia/Kolkata' } }

export class SupabaseStore implements DataStore {
  readonly kind = 'supabase' as const
  private clientP: Promise<SupabaseClient> | null = null
  private readonly config: CloudConfig
  private readonly makeClient?: () => Promise<SupabaseClient>
  private readonly fetchFn: typeof fetch
  private readonly retryDelayMs: number

  /** Options are for tests: a client and a fetch wired to a fake network. */
  constructor(config: CloudConfig, opts: { makeClient?: () => Promise<SupabaseClient>; fetch?: typeof fetch; retryDelayMs?: number } = {}) {
    this.config = config
    this.makeClient = opts.makeClient
    this.fetchFn = opts.fetch ?? ((...a) => fetch(...a))
    this.retryDelayMs = opts.retryDelayMs ?? 500
  }

  /** Free times that arrived with the public page (first week). Dropped as soon as a booking is tried. */
  private firstView: { handle: string; from: number; to: number; at: number; free: Record<string, string[]> } | null = null

  /** Guest call to a server function. `retry`: safe reads only (network loss or 5xx; waits 0.5 s, then 1 s).
   *  Sent as text/plain with no extra headers, so browsers skip the CORS preflight (a whole extra trip). No cookies or
   *  sign-in are involved, and the functions check every input themselves.
   *  https://developer.mozilla.org/docs/Web/HTTP/Guides/CORS#simple_requests
   *  Runs next to the database (our region); retries let Supabase choose, in case that region has trouble.
   *  https://supabase.com/docs/guides/functions/regional-invocation
   *  `early`: the answer to the same call, already under way (it has its own time limit). A try that takes too long counts
   *  as network loss. `headers`: for a call that needs a sign-in. */
  private async request<T>(path: string, body: unknown, retry: boolean, early?: Promise<Response>, headers: Record<string, string> = { 'Content-Type': 'text/plain' }): Promise<T> {
    const attempts = retry ? 3 : 1
    for (let i = 0; ; i++) {
      let res: Response | null = null
      let reply: unknown = null
      const stop = new AbortController()
      const timer = setTimeout(() => stop.abort(), retry ? READ_MS : CHANGE_MS)
      try {
        res = i === 0 && early ? await early : await this.fetchFn(`${this.config.url}${path}${i === 0 ? this.inRegion() : ''}`, {
          method: 'POST', body: JSON.stringify(body), headers, signal: stop.signal,
        })
        reply = await (res.ok ? res.json() : res.json().catch(() => null))
      } catch { res = null /* network loss or too slow: maybe retry below */ } finally { clearTimeout(timer) }
      if (res?.ok) return reply as T
      if (res && res.status < 500) {
        const body = reply as { error?: { code?: string; message?: string }; code?: string } | null
        // A limit: the server's words say how long to wait.
        if (body?.error?.code === 'AVA-3004' && typeof body.error.message === 'string') throw new AvasaraError('AVA-3004', body.error.message)
        throw body?.error?.code ? avaError(body.error.code) : toAvaError({ code: body?.code, status: res.status })
      }
      if (i + 1 >= attempts) throw avaError(res ? 'AVA-9001' : 'AVA-9003')
      await new Promise((r) => setTimeout(r, this.retryDelayMs * 2 ** i))
    }
  }

  private fn<T>(name: 'slots' | 'book' | 'manage', body: unknown, retry: boolean) {
    return this.request<T>(`/functions/v1/${name}`, body, retry)
  }
  private inRegion() { return this.config.region ? `?forceFunctionRegion=${this.config.region}` : '' }

  /** The Supabase client, created once. PKCE: Google returns ?code=, never tokens in the URL (and no clash with #/ routes). */
  client(): Promise<SupabaseClient> {
    this.clientP ??= this.makeClient?.() ?? import('@supabase/supabase-js').then(({ createClient }) =>
      createClient(this.config.url, this.config.key, {
        auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      }))
    return this.clientP
  }

  /** Runs a query and turns any failure (including a dropped connection) into an AVA error. */
  private async run<T>(q: PromiseLike<{ data: T; error: PgError | null }>): Promise<T> {
    let res: { data: T; error: PgError | null }
    try { res = await q } catch (e) { throw toAvaError({ message: String(e) }) }
    if (res.error) throw toAvaError(res.error)
    return res.data
  }

  private async userId(): Promise<string | null> {
    const { data } = await (await this.client()).auth.getSession()
    return data.session?.user.id ?? null
  }

  private async requireUser(): Promise<string> {
    return (await this.userId()) ?? fail('AVA-1001')
  }

  private async loadAccount(id: string, complete = false): Promise<HostAccount | null> {
    const c = await this.client()
    // The host's own links and invite words are kept apart from public meeting data; trouble there must not lock them out.
    const [row, details] = await Promise.all([
      this.run(c.from('profiles').select(ACCOUNT_QUERY).eq('id', id).maybeSingle()),
      this.details(c).catch((e) => { if (complete) throw e; return null }),
    ])
    if (!row) return null
    const account = accountFromRow(row as unknown as AccountRow)
    if (!details) for (const e of account.eventTypes) e.detailsUnknown = true
    for (const d of details ?? []) {
      const e = account.eventTypes.find((x) => x.id === d.event_type_id)
      if (e) Object.assign(e, d.join_link ? { joinLink: d.join_link } : {}, d.invite_note ? { inviteNote: d.invite_note } : {}, d.address && e.meeting === IN_PERSON ? { address: d.address } : {})
    }
    return account
  }

  private details(c: SupabaseClient) {
    return this.run(c.from('meeting_details').select('*')) as Promise<DetailsRow[]>
  }

  /** Asked once per visit. Trouble is not remembered: the next caller asks again. */
  private schemaP: Promise<number> | null = null
  schema(): Promise<number> {
    this.schemaP ??= (async () => {
      const { data, error } = await (await this.client()).rpc('schema_version')
      if (notRunYet(error)) return 14
      if (error) throw toAvaError(error)
      return data as number
    })().catch((e) => { this.schemaP = null; throw e })
    return this.schemaP
  }

  /** Saves the link, address and invite words, or clears them. Doesn't touch the table when there is nothing to change. */
  private async saveDetails(eventTypeId: string, input: EventTypeInput, before?: EventType) {
    const join_link = usesOwnLink(input.meeting) ? input.joinLink?.trim() || null : null
    const invite_note = input.inviteNote?.trim() || null
    const address = input.meeting === IN_PERSON ? input.address?.trim() || null : null
    if (join_link === (before?.joinLink ?? null) && invite_note === (before?.inviteNote ?? null) && address === (before?.address ?? null)) return
    // The column is named only when there is an address to save or clear, and only once it exists (0015).
    const place = (address || before?.address) && await this.schema() >= 15 ? { address } : {}
    const t = (await this.client()).from('meeting_details')
    await this.run(join_link || invite_note || address ? t.upsert({ event_type_id: eventTypeId, join_link, invite_note, ...place }, { onConflict: 'event_type_id' }) : t.delete().eq('event_type_id', eventTypeId))
  }

  private async account(id: string): Promise<HostAccount> {
    return (await this.loadAccount(id)) ?? fail('AVA-1001')
  }

  // ---------------- Guest side ----------------

  async getPublicHost(handle: string): Promise<PublicHost | null> {
    const h = handle.toLowerCase()
    if (handleProblem(h)) return null // not a valid link name: no request needed
    // One call: profile, meetings and the first free times. From "now" for 8 days covers the first week in any time zone.
    const sent = typeof window !== 'undefined' && window.__avasaraPage?.handle === h ? window.__avasaraPage : undefined
    if (sent) delete window.__avasaraPage // good for one use
    const from = sent?.from ?? Date.now()
    const to = sent?.to ?? from + 8 * DAY
    let r: PageReply
    try {
      r = await this.request<PageReply>('/functions/v1/slots', { action: 'page', handle: h, from: new Date(from).toISOString(), to: new Date(to).toISOString() }, true, sent?.reply)
    } catch (e) {
      if (e instanceof AvasaraError && e.code === 'AVA-2001') return null
      throw e
    }
    this.firstView = { handle: h, from, to, at: Date.now(), free: r.free }
    return { profile: profileFromRow({ ...r.profile, role: 'host', created_at: '' }), eventTypes: r.eventTypes.map(eventTypeFromRow), ...(r.paused ? { paused: true } : {}) }
  }

  async getFreeSlots(q: { handle: string; eventSlug: string; from: Date; to: Date }): Promise<Date[]> {
    const v = this.firstView
    // Times before the page was opened are past, so "from" may be earlier the same day.
    if (v && v.handle === q.handle.toLowerCase() && v.free[q.eventSlug] && Date.now() - v.at < FIRST_VIEW_MS && q.from.getTime() > v.from - 2 * DAY && q.to.getTime() <= v.to) {
      return v.free[q.eventSlug].map((s) => new Date(s)).filter((d) => d >= q.from && d < q.to)
    }
    const r = await this.fn<{ slots: string[] }>('slots', { handle: q.handle, eventSlug: q.eventSlug, from: q.from.toISOString(), to: q.to.toISOString() }, true)
    return r.slots.map((s) => new Date(s))
  }

  /** The server re-checks the time and saves it; never retried automatically (no double bookings). */
  async createBooking(input: { handle: string; eventSlug: string; start: Date; guest: GuestDetails; botToken?: string; source?: string; asHost?: boolean }): Promise<BookingReceipt> {
    this.firstView = null // whatever happens next, show fresh times afterwards
    const { name, email, phone, notes, answers, credential } = input.guest
    const r = await this.request<{ id: string; start: string; end: string; token: string; meetUrl?: string | null; joinUrl?: string | null; address?: string; invited?: boolean; inviteLater?: boolean; changeUntil?: string }>(`/functions/v1/${input.asHost ? 'host-actions' : 'book'}`, {
      ...(input.asHost ? { action: 'host-book' } : {}), handle: input.handle, eventSlug: input.eventSlug, start: input.start.toISOString(),
      guest: { name: name.trim(), email: email.trim(), ...(phone?.trim() ? { phone: phone.trim() } : {}), ...(notes?.trim() ? { notes: notes.trim() } : {}), ...(answers ? { answers } : {}), ...(credential ? { credential } : {}) },
      ...(input.botToken ? { botToken: input.botToken } : {}),
      ...(input.source ? { source: input.source } : {}),
    }, false, undefined, input.asHost ? await this.hostHeaders() : undefined)
    return { id: r.id, start: new Date(r.start), end: new Date(r.end), cancelToken: r.token, meetUrl: r.meetUrl ?? undefined, ...(r.joinUrl ? { joinUrl: r.joinUrl } : {}), ...(r.address ? { address: r.address } : {}), invited: r.invited ?? !!r.meetUrl, ...(r.inviteLater ? { inviteLater: true } : {}), ...(r.changeUntil ? { changeUntil: new Date(r.changeUntil) } : {}) }
  }

  /** Guest manage link: a malformed id or token is answered locally, like a wrong one (AVA-3006). */
  private manage(action: 'get' | 'cancel' | 'reschedule', id: string, token: string, more: { start?: Date; cantCome?: true } = {}) {
    if (!/^[0-9a-f-]{36}$/.test(id) || !/^[0-9a-f]{32}$/.test(token)) return fail('AVA-3006')
    return this.fn<GuestView>('manage', { action, id, token, ...more }, action === 'get').then(withDates)
  }
  async getGuestBooking(id: string, token: string): Promise<GuestBooking> { return this.manage('get', id, token) }
  async guestCancel(id: string, token: string, cantCome?: true): Promise<void> { await this.manage('cancel', id, token, { cantCome }) }
  async guestReschedule(id: string, token: string, start: Date): Promise<GuestBooking> { return this.manage('reschedule', id, token, { start }) }

  async coming(what: 'get' | 'yes' | 'no', id: string, token: string, start?: Date): Promise<ComingBooking> {
    if (!/^[0-9a-f-]{36}$/.test(id) || !/^[0-9a-f]{32}$/.test(token)) return fail('AVA-3006')
    const v = await this.fn<Omit<ComingBooking, 'start' | 'end'> & { start: string; end: string }>('manage', { action: `coming-${what}`, id, token, start }, what === 'get')
    return { ...v, start: new Date(v.start), end: new Date(v.end) }
  }

  // ---------------- Sign-in ----------------

  /** The signed-in host. First visit after Google sign-in creates their (empty) profile. */
  async currentHost(): Promise<HostAccount | null> {
    const c = await this.client()
    const { data } = await c.auth.getSession()
    const user = data.session?.user
    if (!user) return null
    const existing = await this.loadAccount(user.id)
    if (existing) return existing
    const meta = (user.user_metadata ?? {}) as { full_name?: string; name?: string }
    // ON CONFLICT DO NOTHING: two tabs (or StrictMode) creating it at once is harmless.
    const { error } = await c.from('profiles').upsert(
      { id: user.id, name: (meta.full_name ?? meta.name ?? '').trim().slice(0, 80), time_zone: browserTimeZone() },
      { onConflict: 'id', ignoreDuplicates: true },
    )
    if (error?.code === '23503') { await this.signOut(); return null } // the account was deleted, in another tab say
    if (error) throw toAvaError(error)
    return this.loadAccount(user.id)
  }

  /** Leaves the page for Google; the promise never resolves (the browser navigates away). */
  async signIn(): Promise<HostAccount> {
    const c = await this.client()
    // https://supabase.com/docs/guides/auth/social-login/auth-google
    const { error } = await c.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${location.origin}${import.meta.env.BASE_URL}` },
    })
    if (error) throw avaError('AVA-1005')
    return new Promise<HostAccount>(() => {})
  }

  /** Ends the session everywhere; if the server can't be reached, still forgets it in this browser (shared computers). */
  /** Sign-in with Google's own button: the ID token comes straight to our page (no redirect via supabase.co).
   *  `nonce` is the RAW value; Google was given its SHA-256. https://supabase.com/docs/reference/javascript/auth-signinwithidtoken */
  async signInWithGoogleIdToken(token: string, nonce: string): Promise<HostAccount> {
    const { error } = await (await this.client()).auth.signInWithIdToken({ provider: 'google', token, nonce })
    if (error) throw avaError('AVA-1005')
    return (await this.currentHost()) ?? fail('AVA-1005')
  }

  // ---------------- Google Calendar (cloud only) ----------------

  /** Connected or not, healthy or not, which Google account. Never the token (the server keeps it encrypted). */
  async calendarStatus(): Promise<CalendarStatus> {
    await this.requireUser()
    const rows = await this.run((await this.client()).rpc('my_google_status')) as { connected: boolean; status: string | null; google_email: string | null; calendar: boolean; sheet_id: string | null; calendar_mode?: string | null; busy_calendars?: number }[]
    const r = rows?.[0]
    const mode = r?.calendar_mode === 'avasara' ? 'avasara' as const : 'primary' as const
    return r?.connected
      ? { connected: true, healthy: r.status === 'ok', email: r.google_email ?? undefined, calendar: r.calendar, sheetId: r.sheet_id ?? undefined, mode, busyCalendars: r.busy_calendars }
      : { connected: false, healthy: false, calendar: false, mode, busyCalendars: r?.busy_calendars }
  }

  /** Hand Google's one-time code to our server with this host's own session (the server exchanges and encrypts it).
   *  `features`: what the host just turned on; the sheet is created (with past bookings) on first use. */
  async connectCalendar(code: string, features: ('calendar' | 'sheet')[] = ['calendar']): Promise<CalendarStatus> {
    const r = await this.hostFn<{ connected: boolean; email?: string | null; calendar: boolean; sheetId: string | null }>('google-calendar', { action: 'connect', code, features })
    return { connected: r.connected, healthy: r.connected, email: r.email ?? undefined, calendar: r.calendar, sheetId: r.sheetId ?? undefined }
  }

  /** The names of the host's calendars, for choosing. `code`: from Google's window, for this one look. */
  async listCalendars(code: string): Promise<CalendarList> {
    return this.hostFn<CalendarList>('google-calendar', { action: 'list-calendars', code })
  }
  async saveBusyCalendars(ids: string[], account: string | null = null): Promise<number> {
    return (await this.hostFn<{ busyCalendars: number }>('google-calendar', { action: 'busy-calendars', ids, account })).busyCalendars
  }

  // ---------------- API keys (cloud only) ----------------

  async apiKeys(): Promise<ApiKey[]> {
    await this.requireUser()
    const rows = await this.run((await this.client()).from('api_keys').select('id,name,scope,hint,created_at,last_used_at').order('created_at')) as { id: string; name: string; scope: 'read' | 'full'; hint: string; created_at: string; last_used_at: string | null }[]
    return rows.map((k) => ({ id: k.id, name: k.name, scope: k.scope, hint: k.hint, createdAt: k.created_at, lastUsedAt: k.last_used_at }))
  }
  /** The new key itself: returned this once, never stored (the database keeps only its hash). */
  async createApiKey(name: string, scope: 'read' | 'full'): Promise<string> {
    await this.requireUser()
    return await this.run((await this.client()).rpc('create_api_key', { p_name: name, p_scope: scope })) as string
  }
  async removeApiKey(id: string): Promise<void> {
    await this.requireUser()
    await this.run((await this.client()).from('api_keys').delete().eq('id', id))
  }

  // ---------------- Reminders (cloud only): Google's reminders on each new booking, for the host ----------------

  /** Undefined until migration 0014 is run (the columns don't exist yet), so the card can hide the setting. */
  async reminders(): Promise<Reminders | undefined> {
    const id = await this.requireUser()
    const { data, error } = await (await this.client()).from('profiles').select('remind_email_min,remind_popup_min').eq('id', id).maybeSingle()
    if (error || !data) return undefined
    return { email: data.remind_email_min ?? null, popup: data.remind_popup_min ?? null }
  }
  async saveReminders(r: Reminders): Promise<void> {
    const id = await this.requireUser()
    await this.run((await this.client()).from('profiles').update({ remind_email_min: r.email, remind_popup_min: r.popup }).eq('id', id))
  }

  /** Bring the sheet fully up to date now (also adds anything a past Google hiccup missed). */
  async sheetSync(): Promise<string> {
    return (await this.hostFn<{ sheetId: string }>('google-calendar', { action: 'sheet-sync' })).sheetId
  }

  /** Stop updating the sheet (it stays in the host's Drive). */
  async sheetOff(): Promise<void> {
    await this.hostFn('google-calendar', { action: 'sheet-off' })
  }

  /** Our copy is gone either way; false: Google didn't confirm, so the host should remove Avasara there. */
  async disconnectCalendar(): Promise<boolean> {
    return (await this.hostFn<{ revoked?: boolean }>('google-calendar', { action: 'disconnect' })).revoked !== false
  }

  private async hostHeaders() {
    const { data } = await (await this.client()).auth.getSession()
    const token = data.session?.access_token ?? fail('AVA-1001')
    return { apikey: this.config.key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  }

  /** A server function called as the signed-in host (their session token proves who they are). */
  private async hostFn<T>(name: string, body: unknown): Promise<T> {
    const headers = await this.hostHeaders()
    let res: Response
    try {
      res = await this.fetchFn(`${this.config.url}/functions/v1/${name}${this.inRegion()}`, {
        method: 'POST', body: JSON.stringify(body),
        headers,
      })
    } catch { throw avaError('AVA-9003') }
    const json = await res.json().catch(() => null) as { error?: { code?: string; message?: string } } | null
    if (!res.ok) throw new AvasaraError(json?.error?.code ?? 'AVA-9001', json?.error?.message ?? MESSAGES['AVA-9001'])
    return json as T
  }

  async signOut(): Promise<void> {
    const { auth } = await this.client()
    const { error } = await auth.signOut()
    if (error) await auth.signOut({ scope: 'local' })
  }

  // ---------------- Host setup and editing ----------------

  async isHandleAvailable(handle: string): Promise<boolean> {
    const h = handle.toLowerCase()
    if (handleProblem(h)) return false
    const c = await this.client()
    const now = await c.rpc('handle_taken', { p_handle: h }) // also names someone gave up in the last 12 months
    if (!notRunYet(now.error)) return !(await this.run(Promise.resolve(now)))
    const [me, taken] = await Promise.all([
      this.userId(),
      this.run(c.from('public_profiles').select('id').eq('handle', h).maybeSingle()),
    ])
    return !taken || taken.id === me
  }

  async completeSetup(input: SetupInput): Promise<HostAccount> {
    const id = await this.requireUser()
    if (badSetup(input)) return fail('AVA-2005')
    // A host who paused every meeting is sent back here: their old slugs must not clash with the new one.
    const taken = (await this.account(id)).eventTypes.map((e) => e.slug)
    const c = await this.client()
    await this.run(c.rpc('complete_setup', {
      p_handle: input.handle.trim().toLowerCase(), p_name: input.name.trim(), p_time_zone: input.timeZone,
      p_weekly: hoursRows(input.weekly), p_event_slug: slugFor(input.firstEvent.title, taken),
      p_event_title: input.firstEvent.title.trim(), p_event_duration_min: input.firstEvent.durationMin, p_event_meeting: input.firstEvent.meeting,
    }))
    return this.account(id)
  }

  async saveProfile(input: ProfileInput): Promise<HostAccount> {
    const id = await this.requireUser()
    if (badProfile(input)) return fail('AVA-2005')
    const c = await this.client()
    await this.run(c.from('profiles').update({
      handle: input.handle.trim().toLowerCase(), name: input.name.trim(), headline: input.headline?.trim() || null,
      place: input.place?.trim() || null, time_zone: input.timeZone,
    }).eq('id', id))
    return this.account(id)
  }

  async saveEventType(given: EventTypeInput): Promise<HostAccount> {
    const id = await this.requireUser()
    if (!given.detailsUnknown && badEventType(given)) return fail('AVA-2005')
    const mine = (await this.account(id)).eventTypes
    const existing = given.id ? mine.find((e) => e.id === given.id) : undefined
    if (given.id && !existing) return fail('AVA-2002')
    if (existing?.detailsUnknown) return fail('AVA-9003') // saving now could delete what we can't see
    // The page never saw the private details: what it doesn't name stays as it is.
    const input = given.detailsUnknown ? { ...given, joinLink: given.joinLink || existing?.joinLink, inviteNote: given.inviteNote || existing?.inviteNote, address: given.address || existing?.address } : given
    if (given.detailsUnknown && badEventType(input)) return fail('AVA-2005')
    const others = mine.filter((e) => e.id !== input.id)
    if (!input.active && !others.some((e) => e.active)) return fail('AVA-2006')
    const title = input.title.trim()
    const slug = existing?.slug ?? slugFor(title, others.map((e) => e.slug))
    const { created_at: _c, join_link: _j, invite_note: _n, ...row } = eventTypeToRow({ ...input, title, id: existing?.id ?? crypto.randomUUID(), hostId: id, slug })
    const c = await this.client()
    if (existing) {
      const { id: rowId, host_id: _h, ...changes } = row
      await this.saveDetails(rowId, input, existing) // first: a link meeting must never go public without its link
      await this.run(c.from('event_types').update(changes).eq('id', rowId))
    } else {
      await this.run(c.from('event_types').insert(row))
      try {
        await this.saveDetails(row.id, input)
      } catch (e) {
        await c.from('event_types').delete().eq('id', row.id) // all or nothing
        throw e
      }
    }
    return this.account(id)
  }

  /** Deletes a meeting type, or pauses it when bookings point at it (the database refuses the delete). */
  async deleteEventType(eventId: string): Promise<HostAccount> {
    const id = await this.requireUser()
    const mine = (await this.account(id)).eventTypes
    if (!mine.some((e) => e.id === eventId)) return fail('AVA-2002')
    if (!mine.some((e) => e.id !== eventId && e.active)) return fail('AVA-2006')
    const c = await this.client()
    const res = await c.from('event_types').delete().eq('id', eventId)
    if (res.error?.code === '23503') await this.run(c.from('event_types').update({ active: false }).eq('id', eventId))
    else if (res.error) throw toAvaError(res.error)
    return this.account(id)
  }

  async saveHours(weekly: WeeklyHours[]): Promise<HostAccount> {
    const id = await this.requireUser()
    if (badHours(weekly)) return fail('AVA-2005')
    await this.run((await this.client()).rpc('save_hours', { p_weekly: hoursRows(weekly) }))
    return this.account(id)
  }

  async setDaysOff(days: string[]): Promise<HostAccount> {
    const id = await this.requireUser()
    if (badDaysOff(days)) return fail('AVA-2005')
    await this.run((await this.client()).rpc('set_days_off', { p_days: [...new Set(days)].sort() }))
    return this.account(id)
  }

  // ---------------- Host bookings ----------------

  /** `complete` (the download): every page, and an error instead of missing notes, links or addresses. */
  async listMyBookings(complete = false): Promise<HostBooking[]> {
    await this.requireUser()
    const c = await this.client()
    // RLS returns only this host's bookings; the meeting details come in the same request.
    // Private notes and the host's own links live in their own tables; trouble there must not hide the bookings.
    const more: Promise<string> = this.schema().catch((e) => { if (complete) throw e; return 14 }).then((v) => (v >= 16 ? 'answers,guest_verified,attended,late_cancel,coming_start,' : ''))
    const [rows, notes, details] = await Promise.all([more.then((m) => this.pages(complete, () => c.from('bookings')
      .select(`${m}id,event_type_id,guest_name,guest_email,guest_phone,notes,meet_url,source,start_utc,end_utc,status,created_at,event_types(title,duration_min,meeting)`)
      .neq('status', 'failed').order('start_utc', { ascending: false }).order('id'))) as Promise<unknown[]>,
      (this.pages(complete, () => c.from('booking_notes').select('booking_id,body').order('booking_id')) as Promise<{ booking_id: string; body: string }[]>).catch(unless(complete)),
      this.details(c).catch(unless(complete)),
    ])
    const noteOf = new Map((notes ?? []).map((n) => [n.booking_id, n.body]))
    const detailsOf = new Map((details ?? []).map((d) => [d.event_type_id, d]))
    return (rows as unknown as BookingJoin[]).map((r) => {
      const b = hostBookingFromJoin(r), d = detailsOf.get(r.event_type_id)
      return { ...b, hostNote: noteOf.get(r.id), joinUrl: (usesOwnLink(b.meeting) && d?.join_link) || undefined, address: (b.meeting === IN_PERSON && d?.address) || undefined }
    })
  }

  /** The database answers with at most 1,000 rows; `all`: keep asking until the last page.
   *  https://supabase.com/docs/reference/javascript/range */
  private async pages<T>(all: boolean, query: () => { range(from: number, to: number): PromiseLike<{ data: T[] | null; error: PgError | null }> }): Promise<T[]> {
    const rows: T[] = []
    for (;;) {
      const page = (await this.run(query().range(rows.length, rows.length + 999))) ?? []
      rows.push(...page)
      if (!all || page.length < 1000) return rows
    }
  }

  async exportMyData(): Promise<MyData> {
    const id = await this.requireUser()
    const [host, bookings] = await Promise.all([this.loadAccount(id, true), this.listMyBookings(true)])
    return { host: host ?? fail('AVA-1001'), bookings }
  }

  async deleteMyAccount(confirm: string): Promise<{ googleRevoked: boolean }> {
    const r = await this.hostFn<{ googleRevoked: boolean }>('host-actions', { action: 'delete-account', confirm })
    await this.signOut()
    return { googleRevoked: r.googleRevoked }
  }

  async saveBookingNote(bookingId: string, note: string): Promise<void> {
    await this.requireUser()
    await this.hostFn('host-actions', { action: 'note', id: bookingId, note })
  }

  async listAttending(): Promise<GuestBooking[]> {
    await this.requireUser()
    const r = await this.hostFn<{ bookings: GuestView[] }>('host-actions', { action: 'attending' })
    return r.bookings.map(withDates)
  }
  async attendingBooking(id: string): Promise<GuestBooking> { return this.attendingAction('attending-get', id) }
  async cancelAttending(id: string, cantCome?: true): Promise<void> { await this.attendingAction('attending-cancel', id, { cantCome }) }
  async moveAttending(id: string, start: Date): Promise<GuestBooking> { return this.attendingAction('attending-move', id, { start }) }
  /** One booking through host-actions: as its guest (attending-*) or as its host (host-*). */
  private async attendingAction(action: string, id: string, more: { start?: Date; cantCome?: true } = {}) {
    await this.requireUser()
    this.firstView = null
    return withDates(await this.hostFn<GuestView>('host-actions', { action, id, ...more }))
  }

  private pushAction(action: string, more: object) { return this.hostFn<PushStatus>('host-actions', { action, ...more }) }
  readonly push = {
    status: (endpoint?: string) => this.pushAction('push-status', { endpoint }),
    add: (s: PushSubscriptionJSON) => this.pushAction('push-add', { endpoint: s.endpoint, p256dh: s.keys?.p256dh, auth: s.keys?.auth }),
    remove: (endpoint: string) => this.pushAction('push-remove', { endpoint }),
    test: async (endpoint: string) => (await this.hostFn<{ sent: boolean }>('host-actions', { action: 'push-test', endpoint })).sent,
  }

  async myPageViews(): Promise<PageViews[]> {
    await this.requireUser()
    return ((await this.run((await this.client()).rpc('my_page_views'))) ?? []) as PageViews[]
  }

  async myBooking(id: string): Promise<GuestBooking> { return this.attendingAction('host-get', id) }
  /** Through the server, so the Google Calendar event moves too (and Google tells the guest). */
  async moveMyBooking(id: string, start: Date): Promise<GuestBooking> { return this.attendingAction('host-move', id, { start }) }

  /** Through the server, so the Google Calendar event is removed too (and Google tells the guest). */
  async cancelBooking(bookingId: string): Promise<void> {
    await this.requireUser()
    await this.hostFn('host-actions', { action: 'cancel', id: bookingId })
  }

  async removedInGoogle(): Promise<string[]> {
    return (await this.hostFn<{ ids: string[] }>('host-actions', { action: 'removed-in-google' })).ids
  }

  async comingLinks(ids: string[]): Promise<Record<string, string>> {
    return (await this.hostFn<{ links: Record<string, string> }>('host-actions', { action: 'coming-links', ids })).links
  }

  async markAttended(id: string, came: boolean | null): Promise<void> {
    await this.requireUser()
    const { error } = await (await this.client()).rpc('mark_attended', { p_booking: id, p_came: came })
    if (error) throw error.code === 'P0002' ? avaError('AVA-2007') : toAvaError(error)
  }
}

const withDates = (v: GuestView): GuestBooking => ({ ...v, start: new Date(v.start), end: new Date(v.end), changeUntil: v.changeUntil ? new Date(v.changeUntil) : undefined })

interface BookingJoin {
  id: string; event_type_id: string; guest_name: string; guest_email: string; guest_phone: string | null; notes: string | null; answers?: Answer[] | null; guest_verified?: boolean; attended?: boolean | null; late_cancel?: boolean; coming_start?: string | null; meet_url?: string | null; source?: string | null
  start_utc: string; end_utc: string; status: HostBooking['status']; created_at: string
  event_types: { title: string; duration_min: number; meeting: string } | null
}

/** Exported for tests. */
export const hostBookingFromJoin = (b: BookingJoin): HostBooking => ({
  id: b.id, eventTitle: b.event_types?.title ?? 'Meeting', durationMin: b.event_types?.duration_min ?? 0, meeting: b.event_types?.meeting ?? '',
  guestName: b.guest_name, guestEmail: b.guest_email, guestPhone: b.guest_phone ?? undefined, notes: b.notes ?? undefined, meetUrl: b.meet_url ?? undefined,
  start: new Date(b.start_utc), end: new Date(b.end_utc), status: b.status, createdAt: new Date(b.created_at), source: b.source ?? undefined,
  ...(b.late_cancel === undefined ? {} : { answers: b.answers ?? undefined, guestVerified: !!b.guest_verified, attended: b.attended, lateCancel: b.late_cancel, saidYes: saidYes(b) }),
})
