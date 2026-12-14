import { useCallback, useEffect, useState } from 'react'
import { messageOf } from '@/data/errors'
import { getStore, type HostBooking } from '@/data/store'

/** The signed-in host's bookings; `reload` after changes or to retry. On failure `error` is set (items keep the last list). */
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
  const reload = useCallback(() => { setError(''); setStamp((s) => s + 1) }, [])
  return { items, error, reload }
}
