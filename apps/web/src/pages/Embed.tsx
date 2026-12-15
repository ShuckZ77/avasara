import { useEffect, useLayoutEffect, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { GuestStoreContext } from '@/data/guest-store'
import { getStore } from '@/data/store'
import { tellParent } from '@/lib/embed'
import { BookingPage } from './BookingPage'

/**
 * /embed/<name>: the booking page for other people's websites (public/embed.js). The ONLY page that may be framed, so
 * it has no link that stays inside the frame and nothing that belongs to a signed-in host. Tells the page around it
 * only its height and, after a booking, the meeting and time; never who booked.
 */
export function Embed() {
  const box = useRef<HTMLDivElement>(null)
  const [params] = useSearchParams()
  const dark = params.get('theme') === 'dark'
  // The website's choice, not the visitor's saved one, so it matches the page around it.
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    document.body.style.background = 'transparent'
  }, [dark])
  useEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const o = new ResizeObserver(() => tellParent({ avasara: 'height', height: el.offsetHeight }))
    o.observe(el)
    return () => o.disconnect()
  }, [])
  return (
    <GuestStoreContext.Provider value={{ store: getStore(), base: '', embed: true }}>
      {/* The frame grows with the page, so "fill the screen" heights would never shrink back. */}
      <div ref={box} className="[&_.min-h-svh]:min-h-0"><BookingPage /></div>
    </GuestStoreContext.Provider>
  )
}
