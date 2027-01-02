// When the host last opened a reminder for a booking, on this device only. Opened, not sent: that happens in their own app.
import type { HostBooking } from '@/data/store'
import { recall, remember } from './device-memory'

const KEY = 'avasara-reminded'
type Saved = Record<string, [opened: number, start: number, end: number]>
function saved(): Saved {
  try { return (JSON.parse(recall(KEY) ?? '{}') as Saved | null) ?? {} } catch { return {} }
}

/** Null: not opened, or the booking has moved since. */
export function openedAt(b: HostBooking): number | null {
  const s = saved()[b.id]
  return s && s[1] === b.start.getTime() ? s[0] : null
}

/** Meetings that are over are forgotten. */
export function noteOpened(b: HostBooking): number {
  const now = Date.now()
  const open = Object.entries(saved()).filter(([, s]) => s[2] > now)
  remember(KEY, JSON.stringify({ ...Object.fromEntries(open), [b.id]: [now, b.start.getTime(), b.end.getTime()] }))
  return now
}
