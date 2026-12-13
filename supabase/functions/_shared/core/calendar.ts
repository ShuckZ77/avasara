import type { TimeRange } from './types.ts'

/**
 * One interface for every calendar a host can connect. Google is the MVP; Microsoft 365
 * (Outlook + Teams) plugs in later without touching the slot engine (decision 2026-12-13).
 * Implementations live outside core/ because they call external APIs:
 *   - google.ts     https://developers.google.com/calendar/api/v3/reference
 *   - microsoft.ts  https://learn.microsoft.com/graph/api/resources/calendar (later phase)
 */
export type CalendarProviderId = 'google' | 'microsoft' | 'fake'

/** Video meeting attached to the event. Teams is reliable on work/school accounts only. */
export type MeetingKind = 'google_meet' | 'teams' | 'none'

export interface NewEvent {
  /** Avasara booking id; providers use it as the idempotency key. */
  bookingId: string
  start: Date
  end: Date
  title: string
  description?: string
  guest: { name: string; email: string }
  meeting: MeetingKind
}

export interface CreatedEvent {
  eventId: string
  joinUrl?: string
}

export interface CalendarProvider {
  readonly id: CalendarProviderId
  /** Busy blocks in [range.start, range.end) across the calendars the host counts as busy. */
  freeBusy(range: TimeRange): Promise<TimeRange[]>
  /** Creates the event and sends the invite. Calling twice with the same bookingId must not duplicate. */
  createEvent(event: NewEvent): Promise<CreatedEvent>
  cancelEvent(eventId: string): Promise<void>
}
