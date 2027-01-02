// What guests and hosts read about the time limit for changes (core/changes.ts).
import { CHANGE_NOTICE_DEFAULT, FIX_MINUTES, hoursBefore } from '@core/changes.ts'
import { timeFormatter } from './format'

const MIN = 60_000
/** "Sun 3 Jan, 11:00 AM" in the reader's zone. */
export const shortWhen = (d: Date, tz: string) =>
  `${new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: tz }).format(d)}, ${timeFormatter(tz).format(d)}`

/** In the editor's closed row. */
export const limitSummary = (min = CHANGE_NOTICE_DEFAULT) => (min ? `changes until ${hoursBefore(min)}` : 'changes until it starts')

/** Before a guest confirms. `now`: this minute, not when the page was opened. Null: until the start, so nothing to say. */
export function bookingLine(notice: number | undefined, start: Date, now: Date = new Date(), tz: string): string | null {
  if (!notice) return null
  const until = new Date(start.getTime() - notice * MIN), fixed = now.getTime() + FIX_MINUTES * MIN
  if (until.getTime() > fixed) return `You can move or cancel until ${shortWhen(until, tz)}.`
  return start.getTime() < fixed ? 'This is very soon, so you can change it only until it starts.' : `This is soon, so you can change it only for ${FIX_MINUTES} minutes after booking.`
}

/** On the private page, while the server says it is open. */
export function leftLine(until: Date, now: number, tz: string): string {
  const left = Math.ceil((until.getTime() - now) / MIN)
  return left > 0 && left < 60 ? `You can move or cancel for ${left} more ${left === 1 ? 'minute' : 'minutes'}.` : `You can move or cancel until ${shortWhen(until, tz)}.`
}

/** Before a guest moves: the limit counts from the new time, and there are no second 15 minutes. */
export function moveLine(notice: number | undefined, start: Date, now: Date = new Date(), tz: string): string | null {
  if (!notice) return null
  const until = new Date(start.getTime() - notice * MIN)
  return until > now ? `You can change the new time until ${shortWhen(until, tz)}.` : 'The new time is soon, so you may not be able to change it again here.'
}
