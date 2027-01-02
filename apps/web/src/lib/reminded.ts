// When the host last opened a reminder for a booking, on this device only. Opened, not sent: that happens in their own app.
import type { HostBooking } from '@/data/store'
import { recall, remember } from './device-memory'

const KEY = 'avasara-reminded'
type Saved = Record<string, [opened: number, start: number, end: number]>
/** Meetings that are over are forgotten as soon as anyone looks. */
function saved(): Saved {
  let all: Saved
  try { all = (JSON.parse(recall(KEY) ?? '{}') as Saved | null) ?? {} } catch { return {} }
  const open = Object.entries(all).filter(([, s]) => s[2] > Date.now())
  const now = Object.fromEntries(open)
  if (open.length < Object.keys(all).length) remember(KEY, open.length ? JSON.stringify(now) : null)
  return now
}

/** Null: not opened, or the booking has moved since. */
export function openedAt(b: HostBooking): number | null {
  const s = saved()[b.id]
  return s && s[1] === b.start.getTime() ? s[0] : null
}

export function noteOpened(b: HostBooking): number {
  const now = Date.now()
  remember(KEY, JSON.stringify({ ...saved(), [b.id]: [now, b.start.getTime(), b.end.getTime()] }))
  return now
}
