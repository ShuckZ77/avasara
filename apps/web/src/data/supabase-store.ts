// Cloud mode: the shared Supabase database. Same contract as LocalStore (store.ts).
// - The Supabase library loads on first use (dynamic import), so guests' first page stays small.
// - Security lives in the database: RLS + grants (0001/0002) decide what each call may touch;
//   multi-row saves are single-transaction functions (0003). This file never sends a host id it chose itself.
// - Guest booking (free slots, book, manage link) needs server functions with the service role: until those
//   are deployed, those methods fail with AVA-9002 and the public site stays in local mode.
// Docs: https://supabase.com/docs/reference/javascript/introduction
import type { SupabaseClient } from '@supabase/supabase-js'
import { AvasaraError, handleProblem, type HostAccount, type PublicHost } from '@core/model.ts'
import type { WeeklyHours } from '@core/types.ts'
import type { CloudConfig } from './config'
import { avaError, fail } from './errors'
import {
  availabilityFromRows, eventTypeFromRow, eventTypeToRow, profileFromRow, toMin,
  type EventTypeRow, type OverrideRow, type ProfileRow, type WeeklyRow,
} from './rows'
import { badDaysOff, badEventType, badHours, badProfile, badSetup, slugFor } from './rules'
import type { BookingReceipt, DataStore, EventTypeInput, GuestBooking, GuestDetails, HostBooking, ProfileInput, SetupInput } from './store'

const EVENT_COLS = 'id,host_id,slug,title,description,meeting,duration_min,interval_min,buffer_before_min,buffer_after_min,min_notice_min,window_days,daily_cap,active,created_at'
/** One request for the whole host account (embedded via the foreign keys to profiles). */
const ACCOUNT_QUERY = `id,handle,name,headline,time_zone,place,role,created_at,event_types(${EVENT_COLS}),availability_weekly(host_id,weekday,start_min,end_min),availability_overrides(host_id,day,start_min,end_min)`

type AccountRow = ProfileRow & { event_types: EventTypeRow[]; availability_weekly: WeeklyRow[]; availability_overrides: OverrideRow[] }
interface PgError { code?: string; message?: string; status?: number }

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

  /** `makeClient` is for tests (a client with a fake fetch). */
  constructor(config: CloudConfig, makeClient?: () => Promise<SupabaseClient>) {
    this.config = config
    this.makeClient = makeClient
  }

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

  private async loadAccount(id: string): Promise<HostAccount | null> {
    const c = await this.client()
    const row = await this.run(c.from('profiles').select(ACCOUNT_QUERY).eq('id', id).maybeSingle())
    return row ? accountFromRow(row as unknown as AccountRow) : null
  }

  private async account(id: string): Promise<HostAccount> {
    return (await this.loadAccount(id)) ?? fail('AVA-1001')
  }

  // ---------------- Guest side ----------------

  async getPublicHost(handle: string): Promise<PublicHost | null> {
    const c = await this.client()
    const p = await this.run(c.from('public_profiles').select('id,handle,name,headline,place,time_zone').eq('handle', handle.toLowerCase()).maybeSingle())
    if (!p) return null
    const events = await this.run(c.from('event_types').select(EVENT_COLS).eq('host_id', p.id).eq('active', true).order('created_at'))
    return {
      profile: profileFromRow({ ...p, role: 'host', created_at: '' } as ProfileRow),
      eventTypes: (events as EventTypeRow[]).map(eventTypeFromRow),
    }
  }

  // Server functions (slots, book, manage) arrive next; see the header comment.
  async getFreeSlots(_q: { handle: string; eventSlug: string; from: Date; to: Date }): Promise<Date[]> { return fail('AVA-9002') }
  async createBooking(_input: { handle: string; eventSlug: string; start: Date; guest: GuestDetails }): Promise<BookingReceipt> { return fail('AVA-9002') }
  async getGuestBooking(_id: string, _token: string): Promise<GuestBooking> { return fail('AVA-9002') }
  async guestCancel(_id: string, _token: string): Promise<void> { return fail('AVA-9002') }
  async guestReschedule(_id: string, _token: string, _start: Date): Promise<GuestBooking> { return fail('AVA-9002') }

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
    await this.run(c.from('profiles').upsert(
      { id: user.id, name: (meta.full_name ?? meta.name ?? '').trim().slice(0, 80), time_zone: browserTimeZone() },
      { onConflict: 'id', ignoreDuplicates: true },
    ))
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

  async saveEventType(input: EventTypeInput): Promise<HostAccount> {
    const id = await this.requireUser()
    if (badEventType(input)) return fail('AVA-2005')
    const mine = (await this.account(id)).eventTypes
    const existing = input.id ? mine.find((e) => e.id === input.id) : undefined
    if (input.id && !existing) return fail('AVA-2002')
    const others = mine.filter((e) => e.id !== input.id)
    if (!input.active && !others.some((e) => e.active)) return fail('AVA-2006')
    const title = input.title.trim()
    const slug = existing?.slug ?? slugFor(title, others.map((e) => e.slug))
    const { created_at: _c, ...row } = eventTypeToRow({ ...input, title, id: existing?.id ?? crypto.randomUUID(), hostId: id, slug })
    const c = await this.client()
    if (existing) {
      const { id: rowId, host_id: _h, ...changes } = row
      await this.run(c.from('event_types').update(changes).eq('id', rowId))
    } else {
      await this.run(c.from('event_types').insert(row))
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

  async listMyBookings(): Promise<HostBooking[]> {
    await this.requireUser()
    const c = await this.client()
    // RLS returns only this host's bookings; the meeting details come in the same request.
    const rows = await this.run(c.from('bookings')
      .select('id,guest_name,guest_email,guest_phone,notes,start_utc,end_utc,status,created_at,event_types(title,duration_min,meeting)')
      .neq('status', 'failed').order('start_utc', { ascending: false }))
    return (rows as unknown as BookingJoin[]).map(hostBookingFromJoin)
  }

  async cancelBooking(bookingId: string): Promise<void> {
    await this.requireUser()
    const c = await this.client()
    const rows = await this.run(c.from('bookings').update({ status: 'cancelled' }).eq('id', bookingId).select('id'))
    if (!rows?.length) fail('AVA-2007')
  }
}

interface BookingJoin {
  id: string; guest_name: string; guest_email: string; guest_phone: string | null; notes: string | null
  start_utc: string; end_utc: string; status: HostBooking['status']; created_at: string
  event_types: { title: string; duration_min: number; meeting: string } | null
}

/** Exported for tests. */
export const hostBookingFromJoin = (b: BookingJoin): HostBooking => ({
  id: b.id, eventTitle: b.event_types?.title ?? 'Meeting', durationMin: b.event_types?.duration_min ?? 0, meeting: b.event_types?.meeting ?? '',
  guestName: b.guest_name, guestEmail: b.guest_email, guestPhone: b.guest_phone ?? undefined, notes: b.notes ?? undefined,
  start: new Date(b.start_utc), end: new Date(b.end_utc), status: b.status, createdAt: new Date(b.created_at),
})
