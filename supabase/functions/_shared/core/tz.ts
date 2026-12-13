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

/**
 * The UTC instant for a wall-clock date and time in `timeZone`.
 * time may be '24:00' (end of day). In a spring-forward gap (e.g. 02:30 in New York on the
 * March change day) the time is moved forward by the gap; in a fall-back overlap the earlier instant is used.
 */
export function zonedToUtc(date: string, time: string, timeZone: string): Date {
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = time.split(':').map(Number)
  const guess = Date.UTC(y, m - 1, d, hh, mm)
  const off1 = offsetMinutes(new Date(guess), timeZone)
  let t = guess - off1 * MIN
  const off2 = offsetMinutes(new Date(t), timeZone)
  if (off2 !== off1) {
    // Crossed a DST change between the guess and the answer.
    const t2 = guess - off2 * MIN
    // Overlap (fall back): both candidates are valid; keep the earlier one.
    // Gap (spring forward): neither maps back exactly; t (computed with the pre-change offset) lands after the gap.
    t = offsetMinutes(new Date(t2), timeZone) === off2 ? Math.min(t, t2) : t
  }
  return new Date(t)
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
