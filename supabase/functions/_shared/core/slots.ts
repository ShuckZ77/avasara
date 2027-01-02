// Slot engine: turns working hours + rules + busy times into bookable slots, and says why the rest are hidden.
// Pure and deterministic: `now` is an input. See docs/modules/booking-engine.md.
import { addDays, toZoned, weekdayOf, zonedToUtc } from './tz.ts'
import type { HiddenReason, SlotInput, SlotResult, TimeRange } from './types.ts'

const MIN = 60_000
const DAY = 86_400_000

const overlaps = (a: TimeRange, b: TimeRange) => a.start < b.end && b.start < a.end

/**
 * Working-hour ranges (UTC) for one host-local date: the override if there is one, else the weekly hours.
 * A range whose end is not after its start runs overnight into the next day (22:00–02:00).
 */
function rangesFor(date: string, input: SlotInput): TimeRange[] {
  const override = input.overrides?.find((o) => o.date === date)
  const local = override ? override.ranges : input.weeklyHours.filter((h) => h.weekday === weekdayOf(date))
  return local
    .filter((r) => r.start !== r.end)
    .map((r) => ({
      start: zonedToUtc(date, r.start, input.hostTimeZone),
      end: zonedToUtc(r.end > r.start ? date : addDays(date, 1), r.end, input.hostTimeZone),
    }))
    .filter((r) => r.end > r.start)
    // Ranges that overlap or touch become one, so a meeting can run across the join and every start is judged once.
    .sort((a, b) => a.start.getTime() - b.start.getTime())
    .reduce<TimeRange[]>((out, r) => {
      const last = out[out.length - 1]
      if (!last || r.start > last.end) out.push(r)
      else if (r.end > last.end) last.end = r.end
      return out
    }, [])
}

export function buildSlots(input: SlotInput): SlotResult {
  const { rules, hostTimeZone: tz, now } = input
  const duration = rules.durationMin * MIN
  // Start times leave room for the break. Without it, a correct break would hide every second time.
  const step = (rules.intervalMin ?? rules.durationMin + Math.max(rules.bufferBeforeMin ?? 0, rules.bufferAfterMin ?? 0)) * MIN
  if (duration <= 0 || step <= 0) throw new Error('durationMin and intervalMin must be positive')

  const earliest = now.getTime() + (rules.minNoticeMin ?? 0) * MIN
  const latest = rules.windowDays ? now.getTime() + rules.windowDays * DAY : Infinity
  const from = input.from.getTime()
  const to = Math.min(input.to.getTime(), latest)

  const before = (rules.bufferBeforeMin ?? 0) * MIN
  const after = (rules.bufferAfterMin ?? 0) * MIN
  const taken = [...input.busy, ...input.bookings]
  // Each booking with its own breaks. The gap between two meetings is the longer of the two breaks, never their sum.
  const withBreaks = input.bookings.map((b) => ({ start: new Date(b.start.getTime() - (b.bufferBeforeMin ?? 0) * MIN), end: new Date(b.end.getTime() + (b.bufferAfterMin ?? 0) * MIN) }))

  // Bookings of this meeting type per host-local date, for the daily cap.
  const perDay = new Map<string, number>()
  for (const b of input.bookings.filter((b) => !b.otherType)) {
    const d = toZoned(b.start, tz).date
    perDay.set(d, (perDay.get(d) ?? 0) + 1)
  }

  const free: TimeRange[] = []
  const hidden: SlotResult['hidden'] = []
  const hide = (start: number, reason: HiddenReason) => hidden.push({ start: new Date(start), reason })
  // A range that runs past midnight can meet the next day's first one: judge each start once.
  const seen = new Set<number>()

  // Walk host-local dates covering [from, to), one day of slack each side for zones far from UTC.
  const lastDate = toZoned(new Date(to), tz).date
  for (let date = addDays(toZoned(new Date(from), tz).date, -1); date <= addDays(lastDate, 1); date = addDays(date, 1)) {
    const capped = !!rules.dailyCap && (perDay.get(date) ?? 0) >= rules.dailyCap

    for (const range of rangesFor(date, input)) {
      for (let s = range.start.getTime(); s < range.end.getTime(); s += step) {
        if (s < from || s >= to || seen.has(s)) continue
        seen.add(s)
        const slot = { start: new Date(s), end: new Date(s + duration) }
        const padded = { start: new Date(s - before), end: new Date(s + duration + after) }

        if (slot.end > range.end) hide(s, 'outside_hours')
        else if (s < earliest) hide(s, 'min_notice')
        else if (input.bookings.some((b) => overlaps(slot, b))) hide(s, 'booked')
        else if (input.busy.some((b) => overlaps(slot, b))) hide(s, 'google_busy')
        else if (taken.some((b) => overlaps(padded, b)) || withBreaks.some((b) => overlaps(slot, b))) hide(s, 'buffer')
        else if (capped) hide(s, 'daily_cap')
        else free.push(slot)
      }
    }
  }

  free.sort((a, b) => a.start.getTime() - b.start.getTime())
  hidden.sort((a, b) => a.start.getTime() - b.start.getTime())
  return { free, hidden }
}
