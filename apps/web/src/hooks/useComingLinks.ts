import { useEffect, useState } from 'react'
import { getStore, type HostBooking } from '@/data/store'

const SOON = 48 * 3_600_000
const MOST = 20 // per request

/** "Still coming?" links for reminders of the next 48 hours, by booking id. Made when the list loads: waiting after a tap would
 *  hold up WhatsApp, and some browsers then block it. No link: the reminder goes without. */
export function useComingLinks(items: HostBooking[] | null): Record<string, string> {
  const [links, setLinks] = useState<Record<string, string>>({})
  useEffect(() => {
    const now = Date.now()
    // `saidYes` is missing until migration 0016 has been run.
    const ids = (items ?? []).filter((b) => b.saidYes !== undefined && b.status === 'confirmed' && b.start.getTime() > now && b.start.getTime() <= now + SOON).map((b) => b.id)
    let alive = true
    for (let i = 0; i < ids.length; i += MOST) getStore().comingLinks?.(ids.slice(i, i + MOST)).then((more) => { if (alive) setLinks((l) => ({ ...l, ...more })) }, () => {})
    return () => { alive = false }
  }, [items])
  return links
}
