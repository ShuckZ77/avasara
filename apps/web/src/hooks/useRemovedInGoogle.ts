import { useEffect, useState } from 'react'
import { getStore } from '@/data/store'

/** Upcoming bookings whose event the host deleted in Google Calendar. Asked once per visit, and only when `ask`: each booking
 *  is a call to Google. No answer: none. */
export function useRemovedInGoogle(ask: boolean): string[] {
  const [ids, setIds] = useState<string[]>([])
  useEffect(() => {
    if (!ask) return
    let alive = true
    getStore().removedInGoogle?.().then((r) => { if (alive) setIds(r) }, () => {})
    return () => { alive = false }
  }, [ask])
  return ids
}
