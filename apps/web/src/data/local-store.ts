// Local mode: the whole data model in this browser (IndexedDB via Dexie; localStorage fallback).
// Same contract as the Supabase adapter, including the server-style re-check before saving a booking.
// Tables mirror supabase/migrations/0001_init.sql exactly (see rows.ts). Not shared between devices.
import { checkBookable } from '@core/booking.ts'
import { AvasaraError, handleProblem, type HostAccount, type PublicHost } from '@core/model.ts'
import type { WeeklyHours } from '@core/types.ts'
import { buildSlots } from '@core/slots.ts'
import type { TimeRange } from '@core/types.ts'
import { defaultBackend, JsonBackend, JSON_KEY, type Backend } from './backend'
import {
  availabilityFromRows, bookingFromRow, eventTypeFromRow, eventTypeToRow, profileFromRow, profileToRow, weeklyToRows,
  type BookingRow, type Tables,
} from './rows'
import type { BookingReceipt, DataStore, EventTypeInput, GuestBooking, GuestDetails, HostBooking, ProfileInput, SetupInput } from './store'
import { SEED_HOST_ID, seedBusy, seedPriya } from './seed'

export const DB_KEY = JSON_KEY
export const SESSION_KEY = 'avasara-session'
const LEGACY_DEMO_KEY = 'avasara-demo-bookings-priya'

/** Messages from docs/errors.md. */
const MESSAGES: Record<string, string> = {
  'AVA-1001': 'Please sign in again.',
  'AVA-2001': "This booking link doesn't exist.",
  'AVA-2002': "This meeting type isn't available.",
  'AVA-2004': 'That link name is taken. Try another.',
  'AVA-2005': 'Check the details and try again.',
  'AVA-2006': 'Keep at least one active meeting type.',
  'AVA-2007': 'That booking was not found.',
  'AVA-3006': "This booking link isn't valid. Check the link in your confirmation.",
  'AVA-3007': 'This booking was cancelled.',
  'AVA-3001': 'Someone just took that time. Pick another.',
  'AVA-3005': "That time can't be booked anymore.",
}
const fail = (code: string): never => { throw new AvasaraError(code, MESSAGES[code]) }

const random = (n = 16) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('')
const uuid = () => crypto.randomUUID()
/** SHA-256 hex: the guest's manage-link token is never stored, only its hash (same as the SQL schema). */
async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('')
}

export class LocalStore implements DataStore {
  readonly kind = 'local' as const
  readonly backend: Backend
  private readonly now: () => Date
  private readonly storage: Storage
  private ready: Promise<void> | null = null

  constructor(opts: { now?: () => Date; storage?: Storage; backend?: Backend } = {}) {
    this.now = opts.now ?? (() => new Date())
    this.storage = opts.storage ?? localStorage
    this.backend = opts.backend ?? (opts.storage ? new JsonBackend(opts.storage) : defaultBackend())
  }

  /** First use: carry over older local formats once, then seed the sample host if the database is empty. */
  private init(): Promise<void> {
    this.ready ??= this.backend.write((t) => {
      if (this.backend.kind === 'indexeddb' || !t.profiles.length) this.importLegacyJson(t)
      if (!t.profiles.some((p) => p.id === SEED_HOST_ID)) this.seed(t)
      this.importLegacyDemoBookings(t)
    }).then(() => undefined)
    return this.ready
  }

  private seed(t: Tables) {
    const s = seedPriya()
    t.profiles.push(profileToRow(s.profile))
    t.event_types.push(...s.eventTypes.map((e) => eventTypeToRow(e)))
    t.availability_weekly.push(...weeklyToRows(SEED_HOST_ID, s.availability.weekly))
  }

  /** v1 local format (one JSON document with camelCase arrays) -> rows; removed after import. */
  private importLegacyJson(t: Tables) {
    try {
      const raw = JSON.parse(this.storage.getItem(JSON_KEY) ?? 'null')
      if (!raw || raw.version !== 1) return
      for (const p of raw.profiles ?? []) if (!t.profiles.some((x) => x.id === p.id)) t.profiles.push(profileToRow(p))
      for (const e of raw.eventTypes ?? []) if (!t.event_types.some((x) => x.id === e.id)) t.event_types.push(eventTypeToRow(e))
      for (const a of raw.availability ?? []) {
        if (!t.availability_weekly.some((x) => x.host_id === a.hostId)) t.availability_weekly.push(...weeklyToRows(a.hostId, a.weekly ?? []))
      }
      for (const b of raw.bookings ?? []) {
        if (t.bookings.some((x) => x.id === b.id)) continue
        t.bookings.push({
          id: b.id, host_id: b.hostId, event_type_id: b.eventTypeId, guest_name: b.guestName || 'Earlier booking', guest_email: b.guestEmail || '',
          guest_phone: b.guestPhone ?? null, notes: b.notes ?? null, start_utc: new Date(b.start).toISOString(), end_utc: new Date(b.end).toISOString(),
          status: b.status ?? 'confirmed', source: null, google_event_id: null, manage_token_hash: '', created_at: new Date(b.createdAt ?? Date.now()).toISOString(),
        })
      }
      if (this.backend.kind === 'indexeddb') this.storage.removeItem(JSON_KEY)
    } catch { /* unreadable old data: ignore */ }
  }

  /** Bookings made on the very first demo page carry over once. */
  private importLegacyDemoBookings(t: Tables) {
    try {
      const old = JSON.parse(this.storage.getItem(LEGACY_DEMO_KEY) ?? '[]') as { start: string; end: string }[]
      for (const o of old) {
        t.bookings.push({
          id: uuid(), host_id: SEED_HOST_ID, event_type_id: `${SEED_HOST_ID}-intro`, guest_name: 'Earlier demo booking', guest_email: '',
          guest_phone: null, notes: null, start_utc: new Date(o.start).toISOString(), end_utc: new Date(o.end).toISOString(),
          status: 'confirmed', source: null, google_event_id: null, manage_token_hash: '', created_at: new Date().toISOString(),
        })
      }
      this.storage.removeItem(LEGACY_DEMO_KEY)
    } catch { /* ignore */ }
  }

  private async tables() {
    await this.init()
    return this.backend.read()
  }

  /** Everything the slot engine needs for one host + meeting type, from a table snapshot. */
  private context(t: Tables, handle: string, eventSlug?: string) {
    const prow = t.profiles.find((p) => p.handle === handle.toLowerCase())
    if (!prow) return fail('AVA-2001')
    const profile = profileFromRow(prow)
    const erow = eventSlug ? t.event_types.find((e) => e.host_id === prow.id && e.slug === eventSlug && e.active) : undefined
    if (eventSlug && !erow) return fail('AVA-2002')
    const availability = availabilityFromRows(prow.id, t.availability_weekly, t.availability_overrides)
    const bookings: TimeRange[] = t.bookings
      .filter((b) => b.host_id === prow.id && (b.status === 'confirmed' || b.status === 'pending'))
      .map((b) => ({ start: new Date(b.start_utc), end: new Date(b.end_utc) }))
    // Local mode has no real calendar: the sample host gets stand-in busy blocks, others none.
    const busyFor = (from: Date, to: Date) => (prow.id === SEED_HOST_ID ? seedBusy(profile.timeZone, { start: from, end: to }) : [])
    return { profile, eventType: erow ? eventTypeFromRow(erow) : undefined!, availability, bookings, busyFor }
  }

  // ---------------- Guest side ----------------

  async getPublicHost(handle: string): Promise<PublicHost | null> {
    const t = await this.tables()
    const prow = t.profiles.find((p) => p.handle === handle.toLowerCase())
    if (!prow) return null
    return { profile: profileFromRow(prow), eventTypes: t.event_types.filter((e) => e.host_id === prow.id && e.active).map(eventTypeFromRow) }
  }

  async getFreeSlots(q: { handle: string; eventSlug: string; from: Date; to: Date }): Promise<Date[]> {
    const { profile, eventType, availability, bookings, busyFor } = this.context(await this.tables(), q.handle, q.eventSlug)
    const { free } = buildSlots({
      rules: eventType, hostTimeZone: profile.timeZone, weeklyHours: availability.weekly, overrides: availability.overrides,
      busy: busyFor(q.from, q.to), bookings, from: q.from, to: q.to, now: this.now(),
    })
    return free.map((s) => s.start)
  }

  async createBooking(input: { handle: string; eventSlug: string; start: Date; guest: GuestDetails }): Promise<BookingReceipt> {
    await this.init()
    const token = random()
    const tokenHash = await sha256(token)
    // Re-check and insert in ONE atomic write: another tab booking the same time waits, then fails the check.
    return this.backend.write((t) => {
      const { profile, eventType, availability, bookings, busyFor } = this.context(t, input.handle, input.eventSlug)
      const at = input.start.getTime()
      const check = checkBookable({
        rules: eventType, hostTimeZone: profile.timeZone, weeklyHours: availability.weekly, overrides: availability.overrides,
        busy: busyFor(new Date(at - 86_400_000), new Date(at + 86_400_000)), bookings, now: this.now(),
      }, input.start)
      if (!check.ok) return fail(check.code)
      const row: BookingRow = {
        id: uuid(), host_id: profile.id, event_type_id: eventType.id,
        guest_name: input.guest.name.trim(), guest_email: input.guest.email.trim(), guest_phone: input.guest.phone?.trim() || null,
        notes: input.guest.notes?.trim() || null, start_utc: input.start.toISOString(), end_utc: check.end.toISOString(),
        status: 'confirmed', source: null, google_event_id: null, manage_token_hash: tokenHash, created_at: this.now().toISOString(),
      }
      t.bookings.push(row)
      return { id: row.id, start: input.start, end: check.end, cancelToken: token }
    })
  }

  // ---------------- Host side ----------------

  private account(t: Tables, hostId: string): HostAccount | null {
    const prow = t.profiles.find((p) => p.id === hostId)
    if (!prow) return null
    const eventTypes = t.event_types.filter((e) => e.host_id === hostId).map(eventTypeFromRow)
    const availability = availabilityFromRows(hostId, t.availability_weekly, t.availability_overrides)
    const setupComplete = !!prow.handle && availability.weekly.length > 0 && eventTypes.some((e) => e.active)
    return { profile: profileFromRow(prow), eventTypes, availability, setupComplete }
  }

  private sessionHostId(): string | null {
    try { return this.storage.getItem(SESSION_KEY) } catch { return null }
  }

  async currentHost(): Promise<HostAccount | null> {
    const id = this.sessionHostId()
    return id ? this.account(await this.tables(), id) : null
  }

  async signIn(): Promise<HostAccount> {
    const existing = await this.currentHost()
    if (existing) return existing
    let tz = 'Asia/Kolkata'
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || tz } catch { /* keep default */ }
    const id = uuid()
    const account = await this.backend.write((t) => {
      t.profiles.push(profileToRow({ id, handle: '', name: '', timeZone: tz, role: 'host' }))
      return this.account(t, id)!
    })
    this.storage.setItem(SESSION_KEY, id)
    return account
  }

  async signOut(): Promise<void> {
    this.storage.removeItem(SESSION_KEY)
  }

  async isHandleAvailable(handle: string): Promise<boolean> {
    const h = handle.toLowerCase()
    if (handleProblem(h)) return false
    const me = this.sessionHostId()
    return !(await this.tables()).profiles.some((p) => p.handle === h && p.id !== me)
  }

  async completeSetup(input: SetupInput): Promise<HostAccount> {
    const id = this.sessionHostId()
    if (!id) return fail('AVA-1001')
    await this.init()
    return this.backend.write((t) => {
      const prow = t.profiles.find((p) => p.id === id)
      if (!prow) return fail('AVA-1001')
      const handle = input.handle.trim().toLowerCase()
      const name = input.name.trim()
      const badHours = input.weekly.length === 0 || input.weekly.some((w) => !(w.end > w.start) || w.weekday < 0 || w.weekday > 6)
      if (handleProblem(handle) || name.length < 2 || badHours || !input.firstEvent.title.trim() || input.firstEvent.durationMin <= 0) return fail('AVA-2005')
      if (t.profiles.some((p) => p.handle === handle && p.id !== id)) return fail('AVA-2004')

      prow.handle = handle
      prow.name = name
      prow.time_zone = input.timeZone
      t.availability_weekly = [...t.availability_weekly.filter((w) => w.host_id !== id), ...weeklyToRows(id, input.weekly)]

      const base = input.firstEvent.title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'meeting'
      let slug = base
      for (let n = 2; t.event_types.some((e) => e.host_id === id && e.slug === slug); n++) slug = `${base}-${n}`
      t.event_types.push(eventTypeToRow({
        id: uuid(), hostId: id, slug, title: input.firstEvent.title.trim(), meeting: input.firstEvent.meeting,
        durationMin: input.firstEvent.durationMin, minNoticeMin: 120, windowDays: 60, active: true,
      }))
      return this.account(t, id)!
    })
  }

  /** Runs a change for the signed-in host atomically and returns the updated account. */
  private async mutate(fn: (t: Tables, hostId: string) => void): Promise<HostAccount> {
    const id = this.sessionHostId()
    if (!id) return fail('AVA-1001')
    await this.init()
    return this.backend.write((t) => {
      if (!t.profiles.some((p) => p.id === id)) return fail('AVA-1001')
      fn(t, id)
      return this.account(t, id)!
    })
  }

  async saveProfile(input: ProfileInput): Promise<HostAccount> {
    return this.mutate((t, id) => {
      const handle = input.handle.trim().toLowerCase()
      const name = input.name.trim()
      if (handleProblem(handle) || name.length < 2 || name.length > 80 || (input.headline ?? '').length > 120) return fail('AVA-2005')
      if (t.profiles.some((p) => p.handle === handle && p.id !== id)) return fail('AVA-2004')
      const p = t.profiles.find((x) => x.id === id)!
      Object.assign(p, { handle, name, headline: input.headline?.trim() || null, place: input.place?.trim() || null, time_zone: input.timeZone })
    })
  }

  async saveEventType(input: EventTypeInput): Promise<HostAccount> {
    return this.mutate((t, id) => {
      const title = input.title.trim()
      const bad = !title || title.length > 80 || input.durationMin < 5 || input.durationMin > 480
        || (input.bufferBeforeMin ?? 0) < 0 || (input.bufferAfterMin ?? 0) < 0 || (input.minNoticeMin ?? 0) < 0
        || (input.windowDays ?? 60) < 1 || (input.windowDays ?? 60) > 365 || (input.dailyCap !== undefined && input.dailyCap < 1)
      if (bad) return fail('AVA-2005')
      const existing = input.id ? t.event_types.find((e) => e.id === input.id && e.host_id === id) : undefined
      if (input.id && !existing) return fail('AVA-2002')
      const others = t.event_types.filter((e) => e.host_id === id && e.id !== input.id)
      if (!input.active && !others.some((e) => e.active)) return fail('AVA-2006')
      let slug = existing?.slug
      if (!slug) {
        const base = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'meeting'
        slug = base
        for (let n = 2; others.some((e) => e.slug === slug); n++) slug = `${base}-${n}`
      }
      const row = eventTypeToRow({ ...input, title, id: existing?.id ?? uuid(), hostId: id, slug }, existing?.created_at)
      t.event_types = [...t.event_types.filter((e) => e.id !== row.id), row]
    })
  }

  async deleteEventType(eventId: string): Promise<HostAccount> {
    return this.mutate((t, id) => {
      const e = t.event_types.find((x) => x.id === eventId && x.host_id === id)
      if (!e) return fail('AVA-2002')
      if (!t.event_types.some((x) => x.host_id === id && x.id !== eventId && x.active)) return fail('AVA-2006')
      if (t.bookings.some((b) => b.event_type_id === eventId)) e.active = false // keep history
      else t.event_types = t.event_types.filter((x) => x.id !== eventId)
    })
  }

  async saveHours(weekly: WeeklyHours[]): Promise<HostAccount> {
    return this.mutate((t, id) => {
      if (!weekly.length || weekly.some((w) => !(w.end > w.start) || w.weekday < 0 || w.weekday > 6)) return fail('AVA-2005')
      t.availability_weekly = [...t.availability_weekly.filter((w) => w.host_id !== id), ...weeklyToRows(id, weekly)]
    })
  }

  async setDaysOff(days: string[]): Promise<HostAccount> {
    return this.mutate((t, id) => {
      if (days.some((d) => !/^\d{4}-\d{2}-\d{2}$/.test(d))) return fail('AVA-2005')
      const unique = [...new Set(days)].sort()
      t.availability_overrides = [
        ...t.availability_overrides.filter((o) => o.host_id !== id),
        ...unique.map((day) => ({ host_id: id, day, start_min: null, end_min: null })),
      ]
    })
  }

  async listMyBookings(): Promise<HostBooking[]> {
    const id = this.sessionHostId()
    if (!id) return fail('AVA-1001')
    const t = await this.tables()
    return t.bookings
      .filter((b) => b.host_id === id && b.status !== 'failed')
      .map((b) => {
        const e = t.event_types.find((x) => x.id === b.event_type_id)
        return {
          id: b.id, eventTitle: e?.title ?? 'Meeting', durationMin: e?.duration_min ?? 0, meeting: e?.meeting ?? '',
          guestName: b.guest_name, guestEmail: b.guest_email, guestPhone: b.guest_phone ?? undefined, notes: b.notes ?? undefined,
          start: new Date(b.start_utc), end: new Date(b.end_utc), status: b.status as HostBooking['status'], createdAt: new Date(b.created_at),
        }
      })
      .sort((a, b) => b.start.getTime() - a.start.getTime())
  }

  async cancelBooking(bookingId: string): Promise<void> {
    await this.mutate((t, id) => {
      const b = t.bookings.find((x) => x.id === bookingId && x.host_id === id)
      if (!b) return fail('AVA-2007')
      b.status = 'cancelled'
    })
  }

  /** Finds a booking by id + secret token (constant work either way; only the hash is stored). */
  private async guestRow(t: Tables, id: string, token: string) {
    const hash = await sha256(token)
    const b = t.bookings.find((x) => x.id === id)
    if (!b || !b.manage_token_hash || b.manage_token_hash !== hash) return fail('AVA-3006')
    return b
  }

  private guestView(t: Tables, b: BookingRow): GuestBooking {
    const p = t.profiles.find((x) => x.id === b.host_id)!
    const e = t.event_types.find((x) => x.id === b.event_type_id)!
    return {
      id: b.id, hostName: p.name, hostHandle: p.handle ?? '', hostTimeZone: p.time_zone, hostPlace: p.place ?? undefined,
      eventSlug: e.slug, eventTitle: e.title, durationMin: e.duration_min, meeting: e.meeting,
      start: new Date(b.start_utc), end: new Date(b.end_utc), status: b.status === 'failed' ? 'cancelled' : b.status,
    }
  }

  async getGuestBooking(id: string, token: string): Promise<GuestBooking> {
    const t = await this.tables()
    return this.guestView(t, await this.guestRow(t, id, token))
  }

  async guestCancel(id: string, token: string): Promise<void> {
    await this.init()
    const hash = await sha256(token)
    await this.backend.write((t) => {
      const b = t.bookings.find((x) => x.id === id && x.manage_token_hash === hash && !!hash)
      if (!b) return fail('AVA-3006')
      b.status = 'cancelled'
    })
  }

  async guestReschedule(id: string, token: string, start: Date): Promise<GuestBooking> {
    await this.init()
    const hash = await sha256(token)
    return this.backend.write((t) => {
      const b = t.bookings.find((x) => x.id === id && x.manage_token_hash === hash && !!hash)
      if (!b) return fail('AVA-3006')
      if (b.status === 'cancelled') return fail('AVA-3007')
      const prow = t.profiles.find((p) => p.id === b.host_id)!
      const erow = t.event_types.find((e) => e.id === b.event_type_id)!
      // Re-check the new time like a new booking, ignoring this booking's own current slot.
      const others = { ...t, bookings: t.bookings.filter((x) => x.id !== b.id) }
      const { profile, eventType, availability, bookings, busyFor } = this.context(others, prow.handle ?? '', erow.slug)
      const at = start.getTime()
      const check = checkBookable({
        rules: eventType, hostTimeZone: profile.timeZone, weeklyHours: availability.weekly, overrides: availability.overrides,
        busy: busyFor(new Date(at - 86_400_000), new Date(at + 86_400_000)), bookings, now: this.now(),
      }, start)
      if (!check.ok) return fail(check.code)
      b.start_utc = start.toISOString()
      b.end_utc = check.end.toISOString()
      return this.guestView(t, b)
    })
  }

  // ---------------- Developer tools (Database page) ----------------

  /** Raw tables, exactly as stored (same shape as the SQL tables). */
  async dump(): Promise<Tables> {
    return this.tables()
  }

  /** Wipe local data and start again from the sample host. */
  async reset(): Promise<void> {
    await this.backend.reset()
    this.storage.removeItem(SESSION_KEY)
    this.ready = null
    await this.init()
  }
}

/** Rows of bookings as the app's model (for host pages later). */
export const bookingsOf = (t: Tables, hostId: string) => t.bookings.filter((b) => b.host_id === hostId).map(bookingFromRow)
