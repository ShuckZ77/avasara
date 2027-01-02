// Local mode: the whole data model in this browser (IndexedDB via Dexie; localStorage fallback).
// Same contract as the Supabase adapter, including the server-style re-check before saving a booking.
// Tables mirror supabase/migrations/0001_init.sql exactly (see rows.ts). Not shared between devices.
import { AvasaraError, handleProblem, IN_PERSON, usesOwnLink, type HostAccount, type PublicHost } from '@core/model.ts'
import type { WeeklyHours } from '@core/types.ts'
import { CHANGE_NOTICE_DEFAULT, changeUntil } from '@core/changes.ts'
import { checkAnswers, questionsFrom } from '@core/questions.ts'
import { notOverMessage } from '@core/account.ts'
import { freeStarts, recheck, schedulingContext, type HostData } from '@core/scheduling.ts'
import { fail } from './errors'
import { badDaysOff, badEventType, badHours, badProfile, badSetup, slugFor } from './rules'
import { defaultBackend, JsonBackend, JSON_KEY, type Backend } from './backend'
import {
  availabilityFromRows, eventTypeFromRow, eventTypeToRow, profileFromRow, profileToRow, saidYes, weeklyToRows,
  type BookingRow, type EventTypeRow, type Tables,
} from './rows'
import type { BookingReceipt, ComingBooking, DataStore, EventTypeInput, GuestBooking, GuestDetails, HostBooking, MyData, PageViews, ProfileInput, SetupInput } from './store'
import { SEED_HOST_ID, seedBusy, seedPriya } from './seed'
import { appUrl, comingPath } from '@/lib/routing'
import { PRIYA } from '@/lib/sample-host'

export const DB_KEY = JSON_KEY
export const SESSION_KEY = 'avasara-session'
const LEGACY_DEMO_KEY = 'avasara-demo-bookings-priya'


const random = (n = 16) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('')
const uuid = () => crypto.randomUUID()
/** SHA-256 hex: the guest's manage-link token is never stored, only its hash (same as the SQL schema). */
async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** What 0016 gives every meeting type. */
const withDefaults = (e: EventTypeRow): EventTypeRow => ({ change_notice_min: CHANGE_NOTICE_DEFAULT, questions: [], guest_google: false, ...e })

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
      // The demo host's name and headline rotate per page load (lib/personas.ts).
      const demo = t.profiles.find((p) => p.id === SEED_HOST_ID)
      if (demo) { demo.name = PRIYA.name; demo.headline = PRIYA.headline }
      this.importLegacyDemoBookings(t)
      t.event_types = t.event_types.map(withDefaults)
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

  /** This browser's tables always have every column. */
  async schema() { return 16 }

  private async tables() {
    await this.init()
    return this.backend.read()
  }

  /** One host's rows, in the shape the shared scheduling code (core/scheduling.ts) expects. */
  private hostData(t: Tables, prow: Tables['profiles'][number]): HostData {
    return {
      profile: prow,
      eventTypes: t.event_types.filter((e) => e.host_id === prow.id),
      weekly: t.availability_weekly.filter((w) => w.host_id === prow.id),
      overrides: t.availability_overrides.filter((o) => o.host_id === prow.id),
      bookings: t.bookings.filter((b) => b.host_id === prow.id),
    }
  }

  /** Scheduling context for a link + meeting type (same code as the server), plus local stand-in busy blocks. */
  private context(t: Tables, handle: string, eventSlug: string, ignoreBookingId?: string) {
    const prow = t.profiles.find((p) => p.handle === handle.toLowerCase())
    if (!prow) return fail('AVA-2001')
    const ctx = schedulingContext(this.hostData(t, prow), eventSlug, ignoreBookingId)
    // Local mode has no real calendar: the sample host gets stand-in busy blocks, others none.
    const busyFor = (from: Date, to: Date) => (prow.id === SEED_HOST_ID ? seedBusy(ctx.profile.timeZone, { start: from, end: to }) : [])
    return { ctx, busyFor }
  }

  // ---------------- Guest side ----------------

  async getPublicHost(handle: string): Promise<PublicHost | null> {
    const t = await this.tables()
    const prow = t.profiles.find((p) => p.handle === handle.toLowerCase())
    if (!prow) return null
    return { profile: profileFromRow(prow), eventTypes: t.event_types.filter((e) => e.host_id === prow.id && e.active).map((e) => eventTypeFromRow({ ...e, join_link: null, invite_note: null, address: null, ...(e.address ? { has_address: true } : {}) })) }
  }

  async getFreeSlots(q: { handle: string; eventSlug: string; from: Date; to: Date }): Promise<Date[]> {
    const { ctx, busyFor } = this.context(await this.tables(), q.handle, q.eventSlug)
    return freeStarts(ctx, q.from, q.to, this.now(), busyFor(q.from, q.to))
  }

  async createBooking(input: { handle: string; eventSlug: string; start: Date; guest: GuestDetails; source?: string; asHost?: boolean }): Promise<BookingReceipt> {
    await this.init()
    const token = random()
    const tokenHash = await sha256(token)
    // Re-check and insert in ONE atomic write: another tab booking the same time waits, then fails the check.
    return this.backend.write((t) => {
      const { ctx, busyFor } = this.context(t, input.handle, input.eventSlug)
      const at = input.start.getTime()
      const erow = t.event_types.find((e) => e.id === ctx.eventType.id)!
      if (input.asHost && this.sessionHostId() !== ctx.profile.id) return fail('AVA-1001')
      // No server here to check a sign-in with; the real one does (booking-api.ts).
      const verified = !!erow.guest_google && !input.asHost
      if (verified && !input.guest.credential) return fail('AVA-3013')
      const given = checkAnswers(questionsFrom(erow.questions), input.guest.answers)
      if (!given.ok) return fail('AVA-3012')
      const check = recheck(ctx, input.start, this.now(), busyFor(new Date(at - 86_400_000), new Date(at + 86_400_000)))
      if (!check.ok) return fail(check.code)
      const row: BookingRow = {
        id: uuid(), host_id: ctx.profile.id, event_type_id: ctx.eventType.id,
        guest_name: input.guest.name.trim(), guest_email: input.guest.email.trim(), guest_phone: input.guest.phone?.trim() || null,
        notes: input.guest.notes?.trim() || null, start_utc: input.start.toISOString(), end_utc: check.end.toISOString(),
        status: 'confirmed', source: input.source ?? null, google_event_id: null, manage_token_hash: tokenHash, created_at: this.now().toISOString(),
        change_notice_min: erow.change_notice_min, answers: given.answers.length ? given.answers : null, guest_verified: verified, late_cancel: false, attended: null,
      }
      t.bookings.push(row)
      const joinUrl = usesOwnLink(ctx.eventType.meeting) ? ctx.eventType.joinLink : undefined
      const { address } = ctx.eventType
      return { id: row.id, start: input.start, end: check.end, cancelToken: token, ...(joinUrl ? { joinUrl } : {}), ...(address ? { address } : {}), ...(row.change_notice_min ? { changeUntil: changeUntil(row) } : {}) }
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
      if (badSetup(input)) return fail('AVA-2005')
      if (t.profiles.some((p) => p.handle === handle && p.id !== id)) return fail('AVA-2004')

      prow.handle = handle
      prow.name = name
      prow.time_zone = input.timeZone
      t.availability_weekly = [...t.availability_weekly.filter((w) => w.host_id !== id), ...weeklyToRows(id, input.weekly)]

      const slug = slugFor(input.firstEvent.title, t.event_types.filter((e) => e.host_id === id).map((e) => e.slug))
      t.event_types.push(withDefaults(eventTypeToRow({
        id: uuid(), hostId: id, slug, title: input.firstEvent.title.trim(), meeting: input.firstEvent.meeting,
        durationMin: input.firstEvent.durationMin, minNoticeMin: 120, windowDays: 60, active: true,
      })))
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
      if (badProfile(input)) return fail('AVA-2005')
      if (t.profiles.some((p) => p.handle === handle && p.id !== id)) return fail('AVA-2004')
      const p = t.profiles.find((x) => x.id === id)!
      Object.assign(p, { handle, name, headline: input.headline?.trim() || null, place: input.place?.trim() || null, time_zone: input.timeZone })
    })
  }

  async saveEventType(input: EventTypeInput): Promise<HostAccount> {
    return this.mutate((t, id) => {
      const title = input.title.trim()
      if (badEventType(input)) return fail('AVA-2005')
      const existing = input.id ? t.event_types.find((e) => e.id === input.id && e.host_id === id) : undefined
      if (input.id && !existing) return fail('AVA-2002')
      const others = t.event_types.filter((e) => e.host_id === id && e.id !== input.id)
      if (!input.active && !others.some((e) => e.active)) return fail('AVA-2006')
      const slug = existing?.slug ?? slugFor(title, others.map((e) => e.slug))
      const row = withDefaults({ ...existing, ...eventTypeToRow({ ...input, title, id: existing?.id ?? uuid(), hostId: id, slug }, existing?.created_at) })
      Object.assign(row, { join_link: usesOwnLink(input.meeting) ? input.joinLink?.trim() || null : null, invite_note: input.inviteNote?.trim() || null, address: input.meeting === IN_PERSON ? input.address?.trim() || null : null })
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
      if (badHours(weekly)) return fail('AVA-2005')
      t.availability_weekly = [...t.availability_weekly.filter((w) => w.host_id !== id), ...weeklyToRows(id, weekly)]
    })
  }

  async setDaysOff(days: string[]): Promise<HostAccount> {
    return this.mutate((t, id) => {
      if (badDaysOff(days)) return fail('AVA-2005')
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
          start: new Date(b.start_utc), end: new Date(b.end_utc), status: b.status as HostBooking['status'], createdAt: new Date(b.created_at), source: b.source ?? undefined, hostNote: b.host_note ?? undefined,
          joinUrl: (!!e && usesOwnLink(e.meeting) && e.join_link) || undefined, address: e?.address || undefined,
          answers: b.answers ?? undefined, guestVerified: !!b.guest_verified, attended: b.attended ?? null, lateCancel: !!b.late_cancel, saidYes: saidYes(b),
        }
      })
      .sort((a, b) => b.start.getTime() - a.start.getTime())
  }

  async saveBookingNote(bookingId: string, note: string): Promise<void> {
    await this.mutate((t, id) => {
      const b = t.bookings.find((x) => x.id === bookingId && x.host_id === id)
      if (!b) return fail('AVA-2007')
      b.host_note = note || null
    })
  }

  async markAttended(bookingId: string, came: boolean | null): Promise<void> {
    await this.mutate((t, id) => {
      const b = t.bookings.find((x) => x.id === bookingId && x.host_id === id && x.status === 'confirmed' && new Date(x.start_utc) <= this.now())
      if (!b) return fail('AVA-2007')
      b.attended = came
    })
  }

  async exportMyData(): Promise<MyData> {
    return { host: (await this.currentHost()) ?? fail('AVA-1001'), bookings: await this.listMyBookings() }
  }

  /** Same rules as the server (_shared/account-api.ts). */
  async deleteMyAccount(confirm: string) {
    const id = this.sessionHostId()
    if (!id) return fail('AVA-1001')
    await this.init()
    await this.backend.write((t) => {
      const handle = t.profiles.find((p) => p.id === id)?.handle
      if (!handle || confirm.trim().toLowerCase() !== handle) return fail('AVA-2005')
      const open = t.bookings.filter((b) => b.host_id === id && b.status !== 'cancelled' && b.status !== 'failed' && new Date(b.end_utc) > this.now()).length
      if (open) throw new AvasaraError('AVA-2008', notOverMessage(open))
      t.profiles = t.profiles.filter((p) => p.id !== id)
      t.event_types = t.event_types.filter((e) => e.host_id !== id)
      t.availability_weekly = t.availability_weekly.filter((w) => w.host_id !== id)
      t.availability_overrides = t.availability_overrides.filter((o) => o.host_id !== id)
      t.bookings = t.bookings.filter((b) => b.host_id !== id)
    })
    await this.signOut()
    return { googleRevoked: true }
  }

  /** Visits are counted by the server; a browser on its own has none. */
  async myPageViews(): Promise<PageViews[]> { return [] }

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

  private guestView(t: Tables, b: BookingRow, mine = false): GuestBooking {
    const p = t.profiles.find((x) => x.id === b.host_id)!
    const e = t.event_types.find((x) => x.id === b.event_type_id)!
    return {
      id: b.id, hostName: p.name, hostHandle: p.handle ?? '', hostTimeZone: p.time_zone, hostPlace: p.place ?? undefined,
      eventSlug: e.slug, eventTitle: e.title, durationMin: e.duration_min, meeting: e.meeting,
      start: new Date(b.start_utc), end: new Date(b.end_utc), status: b.status === 'failed' ? 'cancelled' : b.status,
      ...(usesOwnLink(e.meeting) && e.join_link && b.status !== 'cancelled' ? { joinUrl: e.join_link } : {}),
      ...(e.address && b.status !== 'cancelled' ? { address: e.address } : {}),
      description: e.description ?? undefined,
      ...(!mine && b.change_notice_min && b.status === 'confirmed' && new Date(b.start_utc) > this.now() ? { changeUntil: changeUntil(b), changeNoticeMin: b.change_notice_min, ...(this.now() > changeUntil(b) ? { late: true as const } : {}) } : {}),
      ...(b.answers?.length ? { answers: b.answers } : {}),
    }
  }

  async getGuestBooking(id: string, token: string): Promise<GuestBooking> {
    const t = await this.tables()
    return this.guestView(t, await this.guestRow(t, id, token))
  }

  /** Guests can't move or cancel a meeting that has started or is past the host's time limit; the host still can (same
   *  rules as the server). `cantCome`: late is fine, and marked. */
  private inTime(b: BookingRow, cantCome?: true): BookingRow {
    if (new Date(b.start_utc) <= this.now()) return fail('AVA-3010')
    if (b.status !== 'cancelled' && this.now() > changeUntil(b)) {
      if (!cantCome) return fail('AVA-3011')
      b.late_cancel = true
    }
    return b
  }

  async guestCancel(id: string, token: string, cantCome?: true): Promise<void> {
    await this.init()
    const hash = await sha256(token)
    await this.backend.write((t) => {
      const b = t.bookings.find((x) => x.id === id && x.manage_token_hash === hash && !!hash)
      if (!b) return fail('AVA-3006')
      this.inTime(b, cantCome).status = 'cancelled'
    })
  }

  async guestReschedule(id: string, token: string, start: Date): Promise<GuestBooking> {
    await this.init()
    const hash = await sha256(token)
    return this.backend.write((t) => this.moveRow(t, this.inTime(t.bookings.find((x) => x.id === id && x.manage_token_hash === hash && !!hash) ?? fail('AVA-3006')), start))
  }

  /** Worked out from what is stored, like the server's (_shared/coming-api.ts). */
  private comingToken(b: BookingRow) { return sha256(`coming|${b.manage_token_hash}`).then((h) => h.slice(0, 32)) }

  async comingLinks(ids: string[]): Promise<Record<string, string>> {
    const mine = (await this.tables()).bookings.filter((b) => b.host_id === this.sessionHostId() && ids.includes(b.id) && b.status === 'confirmed' && new Date(b.start_utc) > this.now())
    return Object.fromEntries(await Promise.all(mine.map(async (b) => [b.id, appUrl(comingPath(b.id, await this.comingToken(b)))])))
  }

  async coming(what: 'get' | 'yes' | 'no', id: string, token: string, start?: Date): Promise<ComingBooking> {
    const found = (await this.tables()).bookings.find((b) => b.id === id)
    if (!found || token !== await this.comingToken(found)) return fail('AVA-3006')
    const answer = (t: Tables): ComingBooking => {
      const b = t.bookings.find((x) => x.id === id)!
      if (what !== 'get') {
        if (b.status === 'cancelled') { if (what === 'yes') return fail('AVA-3007') }
        else if (new Date(b.start_utc) <= this.now()) return fail('AVA-3010')
        else if (start?.toISOString() === b.start_utc) {
          if (what === 'yes') b.coming_start = b.start_utc
          else this.inTime(b, true).status = 'cancelled'
        }
      }
      const { hostName, hostHandle, hostTimeZone, eventTitle, eventSlug, durationMin, meeting, start: at, end, status } = this.guestView(t, b)
      return { hostName, hostHandle, hostTimeZone, eventTitle, eventSlug, durationMin, meeting, start: at, end, status: status === 'cancelled' ? status : 'confirmed', saidYes: status !== 'cancelled' && saidYes(b), started: at <= this.now() }
    }
    return what === 'get' ? answer(await this.tables()) : this.backend.write(answer)
  }

  /** Re-checks the new time like a new booking, ignoring this booking's own current slot. */
  private moveRow(t: Tables, b: BookingRow, start: Date, mine = false): GuestBooking {
    if (b.status === 'cancelled') return fail('AVA-3007')
    const prow = t.profiles.find((p) => p.id === b.host_id)!
    const erow = t.event_types.find((e) => e.id === b.event_type_id)!
    const { ctx, busyFor } = this.context(t, prow.handle ?? '', erow.slug, b.id)
    const at = start.getTime()
    const check = recheck(ctx, start, this.now(), busyFor(new Date(at - 86_400_000), new Date(at + 86_400_000)))
    if (!check.ok) return fail(check.code)
    b.start_utc = start.toISOString()
    b.end_utc = check.end.toISOString()
    b.attended = null
    b.coming_start = null
    if (mine) b.change_notice_min = null // the guest didn't choose this time
    return this.guestView(t, b, mine)
  }

  // ---------------- The host's own booking (Move) ----------------
  async myBooking(id: string): Promise<GuestBooking> {
    const t = await this.tables()
    return this.guestView(t, this.attendingRow(t, id, true), true)
  }
  async moveMyBooking(id: string, start: Date): Promise<GuestBooking> {
    await this.init()
    return this.backend.write((t) => this.moveRow(t, this.attendingRow(t, id, true), start, true))
  }

  // ---------------- "I'm attending" ----------------
  // Local accounts have no email, so this is every booking made in this browser with someone else.

  /** A booking made with someone else, or (`mine`) one of this host's own. */
  private attendingRow(t: Tables, id: string, mine = false): BookingRow {
    const me = this.sessionHostId() ?? fail('AVA-1001')
    return t.bookings.find((b) => b.id === id && (b.host_id === me) === mine) ?? fail('AVA-2007')
  }
  async listAttending(): Promise<GuestBooking[]> {
    const me = this.sessionHostId() ?? fail('AVA-1001')
    const t = await this.tables()
    return t.bookings.filter((b) => b.host_id !== me).map((b) => this.guestView(t, b))
  }
  async attendingBooking(id: string): Promise<GuestBooking> {
    const t = await this.tables()
    return this.guestView(t, this.attendingRow(t, id))
  }
  async cancelAttending(id: string, cantCome?: true): Promise<void> {
    await this.init()
    await this.backend.write((t) => { this.inTime(this.attendingRow(t, id), cantCome).status = 'cancelled' })
  }
  async moveAttending(id: string, start: Date): Promise<GuestBooking> {
    await this.init()
    return this.backend.write((t) => this.moveRow(t, this.inTime(this.attendingRow(t, id)), start))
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
