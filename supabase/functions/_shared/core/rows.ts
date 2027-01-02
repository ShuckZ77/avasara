// Row shapes identical to the SQL tables in supabase/migrations/0001_init.sql (snake_case, ISO times),
// plus converters to the app's model. Shared by the browser (local + cloud stores) and the server functions.
// Core rule: pure TypeScript, no dependencies, explicit .ts imports.
import type { Availability, BookingStatus, EventType, Profile } from './model.ts'
import { questionsFrom, type Answer } from './questions.ts'
import type { DateOverride, WeeklyHours } from './types.ts'

export interface ProfileRow { id: string; handle: string | null; name: string; headline: string | null; time_zone: string; place: string | null; role: 'host' | 'admin'; created_at: string }
export interface EventTypeRow {
  id: string; host_id: string; slug: string; title: string; description: string | null; meeting: string
  duration_min: number; interval_min: number | null; buffer_before_min: number; buffer_after_min: number
  min_notice_min: number; window_days: number; daily_cap: number | null; active: boolean; created_at: string
  /** Host only. In the cloud these live in their own table (meeting_details), never in event_types. */
  join_link?: string | null; invite_note?: string | null; address?: string | null
  /** Only in the page answer: guests get the address after they book. */
  has_address?: true
  /** Absent before migration 0016. `questions`: as the host stored it, so always read through questionsFrom(). */
  change_notice_min?: number; questions?: unknown; guest_google?: boolean
}
export interface WeeklyRow { id?: number; host_id: string; weekday: number; start_min: number; end_min: number }
export interface OverrideRow { id?: number; host_id: string; day: string; start_min: number | null; end_min: number | null }
export interface BookingRow {
  id: string; host_id: string; event_type_id: string; guest_name: string; guest_email: string; guest_phone: string | null; notes: string | null
  start_utc: string; end_utc: string; status: BookingStatus | 'failed'; source: string | null; google_event_id: string | null
  /** Which calendar the event is in; null = the host's main calendar. Cloud only. */
  google_calendar_id?: string | null
  manage_token_hash: string; created_at: string
  /** The host's private note, local mode only. In the cloud it lives in booking_notes. */
  host_note?: string | null
  /** Absent before migration 0016 (`'coming_start' in row` tells). change_notice_min: the rule when the guest booked; null:
   *  until the start. late_cancel: "I can't come" after that time. attended: null = not marked. guest_verified: Google proved
   *  the guest's email when they booked. */
  change_notice_min?: number | null; answers?: Answer[] | null; guest_verified?: boolean; late_cancel?: boolean; coming_start?: string | null; attended?: boolean | null
}

/** "Yes, I'm coming" counts for the start time it was said for: after a move it doesn't. */
export const saidYes = (b: Pick<BookingRow, 'start_utc' | 'coming_start'>) => !!b.coming_start && Date.parse(b.coming_start) === Date.parse(b.start_utc)

/** The whole local database: one array per table, same names as SQL. */
export interface Tables {
  profiles: ProfileRow[]
  event_types: EventTypeRow[]
  availability_weekly: WeeklyRow[]
  availability_overrides: OverrideRow[]
  bookings: BookingRow[]
}
export const TABLE_NAMES = ['profiles', 'event_types', 'availability_weekly', 'availability_overrides', 'bookings'] as const
export type TableName = (typeof TABLE_NAMES)[number]
export const emptyTables = (): Tables => ({ profiles: [], event_types: [], availability_weekly: [], availability_overrides: [], bookings: [] })

// ---- minutes <-> "HH:MM" ----
export const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
export const toHHMM = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`

// ---- converters ----
export const profileFromRow = (r: ProfileRow): Profile => ({ id: r.id, handle: r.handle ?? '', name: r.name, headline: r.headline ?? undefined, timeZone: r.time_zone, place: r.place ?? undefined, role: r.role })
export const profileToRow = (p: Profile, createdAt = new Date().toISOString()): ProfileRow => ({ id: p.id, handle: p.handle || null, name: p.name, headline: p.headline ?? null, time_zone: p.timeZone, place: p.place ?? null, role: p.role ?? 'host', created_at: createdAt })

export const eventTypeFromRow = (r: EventTypeRow): EventType => ({
  id: r.id, hostId: r.host_id, slug: r.slug, title: r.title, description: r.description ?? undefined, meeting: r.meeting, active: r.active,
  durationMin: r.duration_min, intervalMin: r.interval_min ?? undefined, bufferBeforeMin: r.buffer_before_min, bufferAfterMin: r.buffer_after_min,
  minNoticeMin: r.min_notice_min, windowDays: r.window_days, dailyCap: r.daily_cap ?? undefined,
  ...(r.join_link ? { joinLink: r.join_link } : {}), ...(r.invite_note ? { inviteNote: r.invite_note } : {}),
  ...(r.address ? { address: r.address } : {}), ...(r.has_address ? { hasAddress: true } : {}),
  ...(r.change_notice_min === undefined ? {} : { changeNoticeMin: r.change_notice_min }), ...(r.questions === undefined ? {} : { questions: questionsFrom(r.questions) }),
  ...(r.guest_google === undefined ? {} : { guestGoogle: r.guest_google }),
})
export const eventTypeToRow = (e: EventType, createdAt = new Date().toISOString()): EventTypeRow => ({
  id: e.id, host_id: e.hostId, slug: e.slug, title: e.title, description: e.description ?? null, meeting: e.meeting,
  duration_min: e.durationMin, interval_min: e.intervalMin ?? null, buffer_before_min: e.bufferBeforeMin ?? 0, buffer_after_min: e.bufferAfterMin ?? 0,
  min_notice_min: e.minNoticeMin ?? 120, window_days: e.windowDays ?? 60, daily_cap: e.dailyCap ?? null, active: e.active, created_at: createdAt,
  // Named only when known: before 0016 these columns don't exist.
  ...(e.changeNoticeMin === undefined ? {} : { change_notice_min: e.changeNoticeMin }), ...(e.questions === undefined ? {} : { questions: e.questions }),
  ...(e.guestGoogle === undefined ? {} : { guest_google: e.guestGoogle }),
})

export function availabilityFromRows(hostId: string, weekly: WeeklyRow[], overrides: OverrideRow[]): Availability {
  const w: WeeklyHours[] = weekly.filter((r) => r.host_id === hostId).map((r) => ({ weekday: r.weekday, start: toHHMM(r.start_min), end: r.end_min === 1440 ? '24:00' : toHHMM(r.end_min) }))
  const byDay = new Map<string, DateOverride>()
  for (const o of overrides.filter((r) => r.host_id === hostId)) {
    const d = byDay.get(o.day) ?? { date: o.day, ranges: [] }
    if (o.start_min !== null && o.end_min !== null) d.ranges.push({ start: toHHMM(o.start_min), end: o.end_min === 1440 ? '24:00' : toHHMM(o.end_min) })
    byDay.set(o.day, d)
  }
  return { hostId, weekly: w, overrides: [...byDay.values()] }
}
export function weeklyToRows(hostId: string, weekly: WeeklyHours[]): WeeklyRow[] {
  return weekly.map((w) => ({ host_id: hostId, weekday: w.weekday, start_min: toMin(w.start), end_min: toMin(w.end) }))
}

