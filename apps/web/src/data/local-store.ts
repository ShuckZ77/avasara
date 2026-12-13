// Local mode: the whole data model in this browser's storage. Same contract as the Supabase adapter,
// including the server-side re-check before saving a booking. Not shared between devices (by design).
import { checkBookable } from '@core/booking.ts'
import { AvasaraError, type Availability, type Booking, type EventType, type Profile, type PublicHost } from '@core/model.ts'
import { buildSlots } from '@core/slots.ts'
import type { BookingReceipt, DataStore, GuestDetails } from './store'
import { SEED_HOST_ID, seedBusy, seedPriya } from './seed'

export const DB_KEY = 'avasara-db'
const LEGACY_DEMO_KEY = 'avasara-demo-bookings-priya'

interface Db {
  version: 1
  profiles: Profile[]
  eventTypes: EventType[]
  availability: Availability[]
  bookings: Booking[]
}

/** Messages from docs/errors.md. */
const MESSAGES: Record<string, string> = {
  'AVA-2001': "This booking link doesn't exist.",
  'AVA-2002': "This meeting type isn't available.",
  'AVA-3001': 'Someone just took that time. Pick another.',
  'AVA-3005': "That time can't be booked anymore.",
}
const fail = (code: string): never => { throw new AvasaraError(code, MESSAGES[code]) }

const random = (n = 16) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('')

export class LocalStore implements DataStore {
  readonly kind = 'local' as const
  private readonly now: () => Date
  private readonly storage: Storage

  constructor(opts: { now?: () => Date; storage?: Storage } = {}) {
    this.now = opts.now ?? (() => new Date())
    this.storage = opts.storage ?? localStorage
  }

  private load(): Db {
    let db: Db | null = null
    try {
      const raw = this.storage.getItem(DB_KEY)
      if (raw) {
        db = JSON.parse(raw) as Db
        for (const b of db.bookings) {
          b.start = new Date(b.start)
          b.end = new Date(b.end)
          b.createdAt = new Date(b.createdAt)
        }
      }
    } catch {
      db = null
    }
    if (!db || db.version !== 1) {
      const s = seedPriya()
      db = { version: 1, profiles: [s.profile], eventTypes: s.eventTypes, availability: [s.availability], bookings: [] }
      this.importLegacyDemoBookings(db)
      this.save(db)
    }
    return db
  }

  /** Bookings made on the earlier demo page (before the store existed) carry over once. */
  private importLegacyDemoBookings(db: Db) {
    try {
      const old = JSON.parse(this.storage.getItem(LEGACY_DEMO_KEY) ?? '[]') as { start: string; end: string }[]
      for (const o of old) {
        db.bookings.push({
          id: random(8), hostId: SEED_HOST_ID, eventTypeId: `${SEED_HOST_ID}-intro`, guestName: 'Earlier demo booking', guestEmail: '',
          start: new Date(o.start), end: new Date(o.end), status: 'confirmed', cancelToken: random(), createdAt: new Date(),
        })
      }
      this.storage.removeItem(LEGACY_DEMO_KEY)
    } catch { /* ignore */ }
  }

  private save(db: Db) {
    this.storage.setItem(DB_KEY, JSON.stringify(db))
  }

  private find(db: Db, handle: string, eventSlug?: string) {
    const profile = db.profiles.find((p) => p.handle === handle.toLowerCase())
    if (!profile) return fail('AVA-2001')
    const eventType = eventSlug ? db.eventTypes.find((e) => e.hostId === profile.id && e.slug === eventSlug && e.active) : undefined
    if (eventSlug && !eventType) return fail('AVA-2002')
    const availability = db.availability.find((a) => a.hostId === profile.id) ?? { hostId: profile.id, weekly: [], overrides: [] }
    const bookings = db.bookings.filter((b) => b.hostId === profile.id && b.status !== 'cancelled')
    // Local mode has no real calendar: the sample host gets stand-in busy blocks, others none.
    const busyFor = (from: Date, to: Date) => (profile.id === SEED_HOST_ID ? seedBusy(profile.timeZone, { start: from, end: to }) : [])
    return { profile, eventType: eventType!, availability, bookings, busyFor }
  }

  async getPublicHost(handle: string): Promise<PublicHost | null> {
    const db = this.load()
    const profile = db.profiles.find((p) => p.handle === handle.toLowerCase())
    if (!profile) return null
    return { profile, eventTypes: db.eventTypes.filter((e) => e.hostId === profile.id && e.active) }
  }

  async getFreeSlots(q: { handle: string; eventSlug: string; from: Date; to: Date }): Promise<Date[]> {
    const { profile, eventType, availability, bookings, busyFor } = this.find(this.load(), q.handle, q.eventSlug)
    const { free } = buildSlots({
      rules: eventType,
      hostTimeZone: profile.timeZone,
      weeklyHours: availability.weekly,
      overrides: availability.overrides,
      busy: busyFor(q.from, q.to),
      bookings,
      from: q.from,
      to: q.to,
      now: this.now(),
    })
    return free.map((s) => s.start)
  }

  async createBooking(input: { handle: string; eventSlug: string; start: Date; guest: GuestDetails }): Promise<BookingReceipt> {
    const db = this.load() // fresh read: another tab may have booked meanwhile
    const { profile, eventType, availability, bookings, busyFor } = this.find(db, input.handle, input.eventSlug)
    const t = input.start.getTime()
    const check = checkBookable({
      rules: eventType,
      hostTimeZone: profile.timeZone,
      weeklyHours: availability.weekly,
      overrides: availability.overrides,
      busy: busyFor(new Date(t - 86_400_000), new Date(t + 86_400_000)),
      bookings,
      now: this.now(),
    }, input.start)
    if (!check.ok) fail(check.code)
    const booking: Booking = {
      id: random(8),
      hostId: profile.id,
      eventTypeId: eventType.id,
      guestName: input.guest.name.trim(),
      guestEmail: input.guest.email.trim(),
      guestPhone: input.guest.phone?.trim() || undefined,
      notes: input.guest.notes?.trim() || undefined,
      start: input.start,
      end: (check as { end: Date }).end,
      status: 'confirmed',
      cancelToken: random(),
      createdAt: this.now(),
    }
    db.bookings.push(booking)
    this.save(db)
    return { id: booking.id, start: booking.start, end: booking.end, cancelToken: booking.cancelToken }
  }
}
