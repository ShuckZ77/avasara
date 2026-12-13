// Display helpers: time zones and dates for the guest. All math stays in core/tz.ts.
import { zonedToUtc } from '@core/tz.ts'

export function detectTimeZone(fallback = 'Asia/Kolkata'): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || fallback
  } catch {
    return fallback
  }
}

/** "India Standard Time", "Eastern Standard Time" … */
export function zoneLongName(tz: string, at: Date = new Date()): string {
  try {
    const p = new Intl.DateTimeFormat('en-GB', { timeZone: tz, timeZoneName: 'long' }).formatToParts(at)
    return p.find((x) => x.type === 'timeZoneName')?.value ?? tz
  } catch {
    return tz
  }
}

/** "Kolkata", "New York", "Port of Spain" */
export function zoneCity(tz: string): string {
  return tz.split('/').pop()!.replace(/_/g, ' ')
}

/** Noon of a local date in a zone (a safe instant for formatting that date). */
export const noonOf = (date: string, tz: string) => zonedToUtc(date, '12:00', tz)

export function timeFormatter(tz: string) {
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: tz })
}

export type DayPart = 'Morning' | 'Afternoon' | 'Evening'
export const DAY_PARTS: DayPart[] = ['Morning', 'Afternoon', 'Evening']

/** Morning < 12:00 ≤ Afternoon < 17:00 ≤ Evening, in the guest's time zone. */
export function dayPart(instant: Date, tz: string): DayPart {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: tz }).format(instant))
  return h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening'
}
