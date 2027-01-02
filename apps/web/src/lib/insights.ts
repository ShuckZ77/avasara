// The numbers on the host's Insights page. Pure, so it is easy to test. Counts only, never guest names.
import { addDays, toZoned } from '@core/tz.ts'
import type { HostBooking, PageViews } from '@/data/store'

export interface Change { now: number; before: number }
export interface Insights {
  /** Last 4 weeks against the 4 before. */
  bookings: Change
  cancelled: Change
  views: Change
  /** Bookings per 100 visits in the last 4 weeks; null when there are too few visits to say. */
  conversion: number | null
  /** 8 weeks, oldest first: bookings made in the 7 days starting `from`. */
  weeks: { from: string; bookings: number }[]
  topTimes: { weekday: number; hour: number; count: number }[]
  sources: { src: string; count: number }[]
  /** First day with a counted visit, if we have fewer than 4 weeks of them. */
  viewsSince: string | null
  /** Meetings of the last 8 weeks that are over. Null until one is marked (or the database can't keep marks yet). */
  attendance: { came: number; missed: number; notMarked: number } | null
}

export function insights(bookings: HostBooking[], views: PageViews[], now: Date, tz: string): Insights {
  const today = toZoned(now, tz).date
  const day = (n: number) => addDays(today, -n)
  const made = bookings.map((b) => ({ b, on: toZoned(b.createdAt, tz).date }))
  const change = (count: (from: string, to: string) => number): Change => ({ now: count(day(27), today), before: count(day(55), day(28)) })
  const between = (d: string, from: string, to: string) => d >= from && d <= to
  const sumViews = (from: string, to: string) => views.filter((v) => between(v.day, from, to)).reduce((n, v) => n + v.views, 0)
  const recent = made.filter((x) => between(x.on, day(55), today))

  const tally = <K extends string>(keys: K[]) => [...keys.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map<K, number>())].sort((a, b) => b[1] - a[1])
  const bookingsChange = change((f, t) => made.filter((x) => between(x.on, f, t)).length)
  const viewsChange = change(sumViews)
  const firstView = views.map((v) => v.day).sort()[0]

  const over = bookings.filter((b) => b.status === 'confirmed' && b.attended !== undefined && b.end <= now && toZoned(b.start, tz).date >= day(55))
  const marked = (v: boolean | null) => over.filter((b) => b.attended === v).length
  // Booked by the host ("Book next"): nobody visited the page for it.
  const byGuests = made.filter((x) => x.b.source !== 'host' && between(x.on, day(27), today)).length

  return {
    bookings: bookingsChange,
    cancelled: change((f, t) => made.filter((x) => x.b.status === 'cancelled' && between(x.on, f, t)).length),
    views: viewsChange,
    conversion: viewsChange.now >= 5 && firstView && firstView <= day(6) ? Math.min(100, Math.round((byGuests / viewsChange.now) * 100)) : null,
    weeks: Array.from({ length: 8 }, (_, i) => {
      const from = day(55 - i * 7)
      return { from, bookings: recent.filter((x) => between(x.on, from, addDays(from, 6))).length }
    }),
    topTimes: tally(recent.filter((x) => x.b.status !== 'cancelled').map(({ b }) => {
      const z = toZoned(b.start, tz)
      return `${new Date(`${z.date}T00:00:00Z`).getUTCDay()}|${Number(z.time.slice(0, 2))}`
    })).slice(0, 3).map(([k, count]) => ({ weekday: Number(k.split('|')[0]), hour: Number(k.split('|')[1]), count })),
    sources: tally(recent.map(({ b }) => b.source ?? '')).slice(0, 5).map(([src, count]) => ({ src, count })),
    attendance: marked(true) + marked(false) ? { came: marked(true), missed: marked(false), notMarked: marked(null) } : null,
    viewsSince: firstView && firstView > day(27) ? firstView : null,
  }
}
