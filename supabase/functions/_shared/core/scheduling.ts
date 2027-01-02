// One host's data -> what the slot engine needs. The SAME code runs in the local demo (LocalStore) and in the
// server functions (slots, book, manage), so the browser and the server always agree on what is free.
import { checkBookable, type BookableResult } from './booking.ts'
import { AvasaraError, type Availability, type EventType, type Profile } from './model.ts'
import { availabilityFromRows, eventTypeFromRow, profileFromRow, type EventTypeRow, type OverrideRow, type ProfileRow, type WeeklyRow } from './rows.ts'
import { buildSlots } from './slots.ts'
import type { BookedRange, TimeRange } from './types.ts'

/** A booking as far as scheduling cares: when, and whether it still holds the time. */
export interface BusyBooking { id: string; start_utc: string; end_utc: string; status: string; event_type_id: string }

export interface HostData {
  profile: ProfileRow
  eventTypes: EventTypeRow[]
  weekly: WeeklyRow[]
  overrides: OverrideRow[]
  bookings: (BusyBooking & { created_at?: string })[]
}

export interface SchedulingContext {
  profile: Profile
  eventType: EventType
  availability: Availability
  /** Active bookings (pending + confirmed) that block time. */
  bookings: BookedRange[]
}

/** Context for one ACTIVE meeting type (AVA-2002 otherwise). `ignoreBookingId`: a booking being moved frees its own slot. */
export function schedulingContext(d: HostData, eventSlug: string, ignoreBookingId?: string): SchedulingContext {
  const erow = d.eventTypes.find((e) => e.host_id === d.profile.id && e.slug === eventSlug && e.active)
  if (!erow) throw new AvasaraError('AVA-2002', "This meeting type isn't available.")
  return {
    profile: profileFromRow(d.profile),
    eventType: eventTypeFromRow(erow),
    availability: availabilityFromRows(d.profile.id, d.weekly, d.overrides),
    bookings: d.bookings
      .filter((b) => b.id !== ignoreBookingId && (b.status === 'confirmed' || b.status === 'pending'))
      .map((b) => {
        const own = d.eventTypes.find((e) => e.id === b.event_type_id) // paused types count too: their bookings still stand
        return { start: new Date(b.start_utc), end: new Date(b.end_utc), bufferBeforeMin: own?.buffer_before_min, bufferAfterMin: own?.buffer_after_min, otherType: b.event_type_id !== erow.id }
      }),
  }
}

/** Free start times in [from, to). `busy`: the host's calendar busy blocks (Google, later). */
export function freeStarts(ctx: SchedulingContext, from: Date, to: Date, now: Date, busy: TimeRange[] = []): Date[] {
  return buildSlots({
    rules: ctx.eventType, hostTimeZone: ctx.profile.timeZone, weeklyHours: ctx.availability.weekly, overrides: ctx.availability.overrides,
    busy, bookings: ctx.bookings, from, to, now,
  }).free.map((s) => s.start)
}

/** The server-side re-check before saving a booking at `start`. */
export function recheck(ctx: SchedulingContext, start: Date, now: Date, busy: TimeRange[] = []): BookableResult {
  return checkBookable({
    rules: ctx.eventType, hostTimeZone: ctx.profile.timeZone, weeklyHours: ctx.availability.weekly, overrides: ctx.availability.overrides,
    busy, bookings: ctx.bookings, now,
  }, start)
}
