import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { AlertsState } from '@/hooks/useAlerts'
import { recall, remember } from '@/lib/device-memory'

const LATER = 'avasara-alerts-later', WEEK = 7 * 86_400_000

/** "Next step" on My Home: offers alerts once, on a device that can show them and was never asked. "Later" hides it for 7 days. */
export function AlertsStep({ view, busy, error, online, turnOn }: AlertsState) {
  const [now] = useState(() => Date.now())
  const [later, setLater] = useState(() => now < Number(recall(LATER)))
  if (view !== 'off' || later || Notification.permission !== 'default') return null
  return (
    <section aria-labelledby="h-step" className="enter rounded-2xl border border-gold bg-surface p-5">
      <h2 id="h-step" className="font-sans text-[16px] font-semibold">Get told when someone books</h2>
      <p className="mt-1 text-[14px] text-muted-foreground">{busy === 'asking' ? 'Your browser is asking. Choose Allow.' : 'An alert on this device for new, moved and cancelled bookings.'}</p>
      {error && <p className="mt-1 text-[13.5px] text-danger">{error}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button disabled={!!busy || !online} onClick={turnOn}>Turn on alerts</Button>
        <Button variant="ghost" className="text-muted-foreground" onClick={() => { remember(LATER, String(now + WEEK)); setLater(true) }}>Later</Button>
      </div>
    </section>
  )
}
