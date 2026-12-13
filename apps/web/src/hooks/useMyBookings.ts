import { useCallback, useEffect, useState } from 'react'
import { getStore, type HostBooking } from '@/data/store'

/** The signed-in host's bookings; `reload` after changes. */
export function useMyBookings() {
  const [items, setItems] = useState<HostBooking[] | null>(null)
  const [stamp, setStamp] = useState(0)
  useEffect(() => {
    let alive = true
    getStore().listMyBookings().then((b) => { if (alive) setItems(b) })
    return () => { alive = false }
  }, [stamp])
  const reload = useCallback(() => setStamp((s) => s + 1), [])
  return { items, reload }
}
