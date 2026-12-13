// Time zone helpers. The ONLY place time zone math happens (docs/modules/booking-engine.md).
// Uses Intl.DateTimeFormat only, so it runs the same in browsers, Deno and Node.
// https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat

const MIN = 60_000
const DAY = 86_400_000

const fmtCache = new Map<string, Intl.DateTimeFormat>()
function fmt(timeZone: string): Intl.DateTimeFormat {
  let f = fmtCache.get(timeZone)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      weekday: 'short',
    })
    fmtCache.set(timeZone, f)
  }
  return f
}

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }

export interface ZonedParts {
  /** 'YYYY-MM-DD' in the zone */
  date: string
  /** 'HH:MM' in the zone */
  time: string
  /** 0 = Sunday … 6 = Saturday */
  weekday: number
  year: number
  month: number
  day: number
  hour: number
  minute: number
}

/** What a UTC instant looks like on a wall clock in `timeZone`. */
export function toZoned(instant: Date, timeZone: string): ZonedParts {
  const p: Record<string, string> = {}
  for (const part of fmt(timeZone).formatToParts(instant)) p[part.type] = part.value
  const year = Number(p.year), month = Number(p.month), day = Number(p.day)
  const hour = Number(p.hour), minute = Number(p.minute)
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    time: `${p.hour}:${p.minute}`,
    weekday: WEEKDAYS[p.weekday],
    year, month, day, hour, minute,
  }
}

/** Offset of `timeZone` from UTC at `instant`, in minutes (Kolkata = +330, New York winter = -300). */
export function offsetMinutes(instant: Date, timeZone: string): number {
  const z = toZoned(instant, timeZone)
  const asUtc = Date.UTC(z.year, z.month - 1, z.day, z.hour, z.minute)
  const truncated = Math.floor(instant.getTime() / MIN) * MIN
  return Math.round((asUtc - truncated) / MIN)
}

/** The wall-clock time an instant shows in `timeZone`, as if it were UTC (ms). */
function wallMs(instant: number, timeZone: string): number {
  const z = toZoned(new Date(instant), timeZone)
  return Date.UTC(z.year, z.month - 1, z.day, z.hour, z.minute)
}

/**
 * The UTC instant for a wall-clock date and time in `timeZone`. time may be '24:00' (end of day).
 * - Normal times: the unique instant showing that wall time.
 * - Fall-back overlap (a wall time that happens twice): the EARLIER instant.
 * - Spring-forward gap (a wall time that never happens): moved FORWARD by the gap (02:30 -> 03:30).
 * Method: try the offsets in force a day before and a day after, keep candidates that map back
 * to the requested wall time, pick the earliest; if none (a gap), use the pre-change offset.
 */
export function zonedToUtc(date: string, time: string, timeZone: string): Date {
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = time.split(':').map(Number)
  const local = Date.UTC(y, m - 1, d, hh, mm)
  const before = offsetMinutes(new Date(local - DAY), timeZone)
  const after = offsetMinutes(new Date(local + DAY), timeZone)
  const candidates = [...new Set([before, after, offsetMinutes(new Date(local), timeZone)])]
    .map((off) => local - off * MIN)
    .filter((t) => wallMs(t, timeZone) === local)
  if (candidates.length) return new Date(Math.min(...candidates))
  // Gap: the wall time was skipped. Using the offset from before the change lands after the gap.
  return new Date(local - before * MIN)
}

/** 'YYYY-MM-DD' plus n days (calendar arithmetic, no time zone involved). */
export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d) + n * DAY).toISOString().slice(0, 10)
}

/** Weekday of a calendar date, 0 = Sunday. */
export function weekdayOf(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

/** Is this a valid IANA time zone name? */
export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone })
    return true
  } catch {
    return false
  }
}
