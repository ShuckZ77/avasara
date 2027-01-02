// Sample host "Priya": the landing demo card and the /demo booking page (always sample data in the visitor's browser).
// All availability comes from the real slot engine (AGENTS.md rule 4).
import { buildSlots } from '@core/slots.ts'
import { addDays, toZoned, zonedToUtc } from '@core/tz.ts'
import type { EventRules, TimeRange, WeeklyHours } from '@core/types.ts'
import { noonOf } from '@/lib/format'
import { DEMO_HOST, initialsOf } from '@/lib/personas'

export interface SampleEventType {
  slug: string
  title: string
  durationMin: number
  meeting: string
  description: string
}

export interface SampleHost {
  handle: string
  name: string
  initials: string
  headline: string
  timeZone: string
  place: string
  hours: WeeklyHours[]
  eventTypes: SampleEventType[]
}

export const PRIYA: SampleHost = {
  handle: 'priya',
  // Display name and headline rotate per page load (lib/personas.ts); the link name stays 'priya'.
  name: DEMO_HOST.name,
  initials: initialsOf(DEMO_HOST.name),
  headline: DEMO_HOST.headline,
  timeZone: 'Asia/Kolkata',
  place: 'India',
  hours: [1, 2, 3, 4, 5, 6].flatMap((weekday) => [
    { weekday, start: '09:30', end: '13:00' },
    { weekday, start: '14:30', end: '19:30' },
  ]),
  eventTypes: [
    { slug: 'intro', title: 'Intro call', durationMin: 30, meeting: 'Google Meet', description: 'A free first chat to see if we are a good fit.' },
    { slug: 'session', title: 'Coaching session', durationMin: 60, meeting: 'Google Meet', description: 'A focused 1:1 session on your goals.' },
  ],
}

/** Deterministic "already busy" blocks so the sample calendar looks lived-in. */
export function sampleBusy(host: SampleHost, fromDate: string, days: number): TimeRange[] {
  const busy: TimeRange[] = []
  for (let i = 0; i < days; i++) {
    const d = addDays(fromDate, i)
    const n = Number(d.slice(8, 10))
    const at = (t: string) => zonedToUtc(d, t, host.timeZone)
    if (n % 2) busy.push({ start: at('11:00'), end: at('12:00') })
    if (n % 3 === 0) busy.push({ start: at('15:30'), end: at('16:30') })
    if (n % 4 === 1) busy.push({ start: at('18:00'), end: at('19:00') })
  }
  return busy
}

export interface DayAvailability {
  /** Guest-local date 'YYYY-MM-DD' */
  date: string
  slots: Date[]
}

/** Free slots grouped by the guest's local date, for `count` days starting today (guest time). */
export function availability(opts: {
  host: SampleHost
  durationMin: number
  guestTimeZone: string
  now: Date
  startDate?: string
  count: number
  bookings: TimeRange[]
}): DayAvailability[] {
  const { host, guestTimeZone: tz, now, count } = opts
  const start = opts.startDate ?? toZoned(now, tz).date
  const from = zonedToUtc(start, '00:00', tz)
  const to = zonedToUtc(addDays(start, count), '00:00', tz)
  const rules: EventRules = { durationMin: opts.durationMin, intervalMin: 30, minNoticeMin: 120, windowDays: 60 }
  const { free } = buildSlots({
    rules,
    hostTimeZone: host.timeZone,
    weeklyHours: host.hours,
    busy: sampleBusy(host, addDays(toZoned(from, host.timeZone).date, -1), count + 2),
    bookings: opts.bookings,
    from,
    to,
    now,
  })
  return Array.from({ length: count }, (_, i) => {
    const date = addDays(start, i)
    return { date, slots: free.filter((s) => toZoned(s.start, tz).date === date).map((s) => s.start) }
  })
}

/** The front page's three pictures (components/landing/Scenes.tsx): 10:30 on the next Tuesday with an odd date. On odd
 *  days this host is busy from 11 to 12 (sampleBusy): the calendar picture shows it, and the slot engine leaves it out. */
export function sceneDay(now: Date) {
  const tz = PRIYA.timeZone
  let date = addDays(toZoned(now, tz).date, 1)
  while (noonOf(date, tz).getUTCDay() !== 2 || Number(date.slice(8)) % 2 === 0) date = addDays(date, 1)
  const days = availability({ host: PRIYA, durationMin: 30, guestTimeZone: tz, now, startDate: addDays(date, -1), count: 5, bookings: [] })
  return { date, start: zonedToUtc(date, '10:30', tz), days }
}
export type SceneDay = ReturnType<typeof sceneDay>
