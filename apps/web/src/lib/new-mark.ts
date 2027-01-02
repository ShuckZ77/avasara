import { useEffect, useState } from 'react'
import type { HostBooking } from '@/data/store'
import { recall, remember } from './device-memory'

/** One visit: My Home and Bookings mark the same bookings, and an app left open for days doesn't mark them for ever. */
const VISIT_MS = 30 * 60_000
const visits = new Map<string, { since: number; at: number }>()

/** The newest booking this host had already seen on this device. Infinity: first visit, or storage is blocked. */
function seenBefore(hostId: string): number {
  const now = Date.now(), v = visits.get(hostId)
  if (v && now - v.at < VISIT_MS) return v.since
  const saved = recall(`avasara-seen-${hostId}`)
  const since = saved === null || !Number.isFinite(Number(saved)) ? Infinity : Number(saved)
  visits.set(hostId, { since, at: now })
  return since
}

/** Was this booking made since the host's last visit on this device? The list counts as seen once every new booking is on the
 *  screen (`shown`: My Home has room for three). What is kept is the time of the newest booking, not the clock, so a wrong clock here changes nothing. */
export function useNewMark(hostId: string, items: HostBooking[] | null, shown = items): (b: HostBooking) => boolean {
  const [since] = useState(() => seenBefore(hostId))
  const isNew = (b: HostBooking) => b.status !== 'cancelled' && b.createdAt.getTime() > since
  const hidden = !!items?.some((b) => isNew(b) && !shown!.includes(b))
  useEffect(() => {
    if (!items || hidden) return
    const newest = Math.max(0, Number(recall(`avasara-seen-${hostId}`)) || 0, ...items.map((b) => b.createdAt.getTime()))
    remember(`avasara-seen-${hostId}`, String(newest))
  }, [hostId, items, hidden])
  return isNew
}
