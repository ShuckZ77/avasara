// Data model shared by every store (local, Supabase, SQLite). Mirrors docs/modules/data.md tables.
// Pure types: no Deno, Node or browser APIs. All instants are UTC Dates.
import type { DateOverride, EventRules, TimeRange, WeeklyHours } from './types.ts'

/** `profiles`: public fields of a host. */
export interface Profile {
  id: string
  handle: string
  name: string
  headline?: string
  timeZone: string
  /** Country or city shown to guests, e.g. "India". */
  place?: string
}

/** `event_types`: one bookable meeting. */
export interface EventType extends EventRules {
  id: string
  hostId: string
  slug: string
  title: string
  description?: string
  /** Shown to guests, e.g. "Google Meet". */
  meeting: string
  active: boolean
}

/** `availability`: weekly hours + date overrides, in the host's time zone. */
export interface Availability {
  hostId: string
  weekly: WeeklyHours[]
  overrides: DateOverride[]
}

export type BookingStatus = 'pending' | 'confirmed' | 'cancelled'

/** `bookings`: owner-only. Guests never read this table. */
export interface Booking extends TimeRange {
  id: string
  hostId: string
  eventTypeId: string
  guestName: string
  guestEmail: string
  guestPhone?: string
  notes?: string
  status: BookingStatus
  cancelToken: string
  createdAt: Date
}

/** What a guest may see about a host. */
export interface PublicHost {
  profile: Profile
  eventTypes: EventType[]
}

/** Errors carry an AVA code from docs/errors.md and a message safe to show users. */
export class AvasaraError extends Error {
  readonly code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
    this.name = 'AvasaraError'
  }
}
