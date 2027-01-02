import { useEffect, useState } from 'react'

/** The time, for a screen that stays open: looked at every minute, and at once when the person comes back to it. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const look = () => setNow(Date.now())
    const t = window.setInterval(look, 60_000)
    document.addEventListener('visibilitychange', look)
    return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', look) }
  }, [])
  return now
}
