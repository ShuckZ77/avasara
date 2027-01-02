// Display helpers: time zones and dates for the guest. All math stays in core/tz.ts.
import { zonedToUtc } from '@core/tz.ts'

/** The zone a guest chose on a booking page, else this device's. */
export function guestZone(): string {
  try { return localStorage.getItem('avasara-guest-tz') || detectTimeZone() } catch { return detectTimeZone() }
}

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
    const name = p.find((x) => x.type === 'timeZoneName')?.value ?? tz
    return /^GMT([+-]00:00)?$/.test(name) ? 'Greenwich Mean Time' : name
  } catch {
    return tz
  }
}

/** How many weeks a guest may page through: enough to reach the last bookable day ("How far ahead"), and no empty ones. */
export const weeksToShow = (windowDays = 60) => Math.floor(windowDays / 7) + 1

/** "Kolkata", "New York", "Port of Spain" */
export function zoneCity(tz: string): string {
  const city = tz.split('/').pop()!.replace(/_/g, ' ')
  return city === 'Calcutta' ? 'Kolkata' : city // Chrome still reports the old name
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

/** "9:30–11:30 AM": a compact range of start times in the guest's zone (shared AM/PM collapsed). */
export function timeRange(from: Date, to: Date, tz: string): string {
  const fmt = timeFormatter(tz)
  if (from.getTime() === to.getTime()) return fmt.format(from)
  try {
    return fmt.formatRange(from, to).replace(/\s*[–-]\s*/, '–')
  } catch {
    return `${fmt.format(from)}–${fmt.format(to)}`
  }
}
