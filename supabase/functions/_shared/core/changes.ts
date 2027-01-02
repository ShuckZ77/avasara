// Until when a guest may move or cancel. The rule is stored with the booking, so editing a meeting never changes old bookings.
const MIN = 60_000
export const CHANGE_NOTICE = [0, 60, 120, 240, 720, 1440, 2880] as const
export const CHANGE_NOTICE_DEFAULT = 1440
/** Everyone gets this long to fix a mistake, even when they book inside the cut-off. */
export const FIX_MINUTES = 15
/** "24 hours before", "1 hour before": every choice is in whole hours. */
export const hoursBefore = (min: number) => `${min / 60} ${min === 60 ? 'hour' : 'hours'} before`

/** No stored rule (older bookings, and ones the host moved): until the start. */
export function changeUntil(b: { start_utc: string; created_at: string; change_notice_min?: number | null }): Date {
  const start = Date.parse(b.start_utc)
  if (!b.change_notice_min) return new Date(start)
  return new Date(Math.min(start, Math.max(start - b.change_notice_min * MIN, Date.parse(b.created_at) + FIX_MINUTES * MIN)))
}
