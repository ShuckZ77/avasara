// Which bookings a host looks at when: still to come, today and tomorrow, and over but not marked. Days are the host's.
import { addDays, toZoned } from '@core/tz.ts'
import type { HostBooking } from '@/data/store'

/** Bookings still to come or running, soonest first. */
export const upcoming = (items: HostBooking[] | null, now: number) =>
  (items ?? []).filter((b) => b.status !== 'cancelled' && b.end.getTime() >= now).sort((a, b) => a.start.getTime() - b.start.getTime())

/** `today` includes one that began before midnight and is still running. `later`: the first one after tomorrow. */
export function agenda(items: HostBooking[] | null, now: number, tz: string): { today: HostBooking[]; tomorrow: HostBooking[]; later?: HostBooking } {
  const day = (d: Date) => toZoned(d, tz).date
  const today = day(new Date(now)), tomorrow = addDays(today, 1)
  const next = upcoming(items, now)
  return { today: next.filter((b) => day(b.start) <= today), tomorrow: next.filter((b) => day(b.start) === tomorrow), later: next.find((b) => day(b.start) > tomorrow) }
}

const RECENT = 14 * 86_400_000
/** Over in the last 14 days and not marked Came or Didn't come. Older ones are left in peace. */
export const notMarked = (items: HostBooking[] | null, now: number) =>
  (items ?? []).filter((b) => b.status === 'confirmed' && b.attended === null && b.end.getTime() < now && b.end.getTime() >= now - RECENT)
