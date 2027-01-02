// Shared booking types. Pure TypeScript: no Deno, Node or browser APIs (docs/modules/booking-engine.md).
// Every instant is UTC. Local dates/times ('YYYY-MM-DD', 'HH:MM') are always paired with an IANA time zone.

/** An instant range in UTC. `end` is exclusive. */
export interface TimeRange {
  start: Date
  end: Date
}

/** A booking already made, with the breaks of ITS OWN meeting type around it. `otherType`: not the type being booked, so it
 *  doesn't count towards that type's daily cap. */
export interface BookedRange extends TimeRange { bufferBeforeMin?: number; bufferAfterMin?: number; otherType?: boolean }

/** Working hours for one weekday in the host's time zone. 0 = Sunday … 6 = Saturday. `end` may be '24:00'. */
export interface WeeklyHours {
  weekday: number
  start: string
  end: string
}

/** Replaces the weekly hours for one local date. Empty `ranges` = day off. */
export interface DateOverride {
  date: string
  ranges: { start: string; end: string }[]
}

/** The rules of one event type (the `event_types` table). */
export interface EventRules {
  durationMin: number
  /** Step between slot starts; defaults to `durationMin`. */
  intervalMin?: number
  bufferBeforeMin?: number
  bufferAfterMin?: number
  /** Earliest bookable start is `now + minNoticeMin`. */
  minNoticeMin?: number
  /** How far ahead guests can book, in days from `now`. */
  windowDays?: number
  /** Max bookings of this type per host-local day; 0 or undefined = no cap. */
  dailyCap?: number
}

export type HiddenReason = 'outside_hours' | 'min_notice' | 'buffer' | 'google_busy' | 'booked' | 'daily_cap'

export interface SlotInput {
  rules: EventRules
  hostTimeZone: string
  weeklyHours: WeeklyHours[]
  overrides?: DateOverride[]
  /** Busy blocks from the host's calendar provider (Google today, Microsoft later). */
  busy: TimeRange[]
  /** Avasara bookings with status confirmed or pending. */
  bookings: BookedRange[]
  /** The range the guest is looking at. */
  from: Date
  to: Date
  now: Date
}

export interface SlotResult {
  free: TimeRange[]
  hidden: { start: Date; reason: HiddenReason }[]
}
