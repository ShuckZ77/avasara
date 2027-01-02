import { useCallback, useEffect, useState } from 'react'
import { messageOf } from '@/data/errors'
import { getStore, type HostBooking } from '@/data/store'

/** The signed-in host's bookings; `reload` after changes or to retry. Asked again when the host comes back to a page left
 *  open, so nobody new is missing and nobody who cancelled gets a reminder; if that fails, the list stays as it was. On failure `error` is set (items keep the last list). */
export function useMyBookings() {
  const [items, setItems] = useState<HostBooking[] | null>(null)
  const [error, setError] = useState('')
  const [stamp, setStamp] = useState(0)
  useEffect(() => {
    let alive = true
    getStore().listMyBookings().then(
      (b) => { if (alive) { setItems(b); setError('') } },
      (e) => { if (alive) setError(messageOf(e)) },
    )
    return () => { alive = false }
  }, [stamp])
  useEffect(() => {
    if (!items) return
    const loaded = Date.now()
    let alive = true
    const back = () => {
      if (document.visibilityState === 'visible' && Date.now() - loaded > 60_000) getStore().listMyBookings().then((b) => { if (alive) setItems(b) }, () => {})
    }
    document.addEventListener('visibilitychange', back)
    return () => { alive = false; document.removeEventListener('visibilitychange', back) }
  }, [items])
  const reload = useCallback(() => { setError(''); setStamp((s) => s + 1) }, [])
  return { items, error, reload }
}
