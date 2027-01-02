import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { AlertsState } from '@/hooks/useAlerts'
import { recall, remember } from '@/lib/device-memory'

const LATER = 'avasara-alerts-later', WEEK = 7 * 86_400_000

/** "Next step" on My Home: offers alerts once, on a device that can show them and was never asked. "Later" hides it for 7 days.
 *  Once used it stays and says how it went: the alerts card, which says it too (and aloud), is far below on a phone. */
export function AlertsStep({ view, busy, note, error, online, turnOn }: AlertsState) {
  const [now] = useState(() => Date.now())
  const [later, setLater] = useState(() => now < Number(recall(LATER)))
  const [used, setUsed] = useState(false)
  const on = view === 'on'
  const offer = view === 'off' && !later && Notification.permission === 'default'
  const result = used && (on || view === 'blocked' || !!busy || !!error)
  if (!offer && !result) return null
  const line = busy === 'asking' ? 'Your browser is asking. Choose Allow.'
    : on ? note || 'This device gets alerts.'
      : view === 'blocked' ? 'To allow them, see "Alerts on this device" below.'
        : 'An alert on this device for new, moved and cancelled bookings.'
  return (
    <section aria-labelledby="h-step" className="enter rounded-2xl border border-gold bg-surface p-5">
      <h2 id="h-step" className="font-sans text-[16px] font-semibold">{on ? 'Alerts are on' : view === 'blocked' ? 'Alerts are blocked in this browser' : 'Get told when someone books'}</h2>
      <p className="mt-1 text-[14px] text-muted-foreground">{line}</p>
      {error && <p className="mt-1 text-[13.5px] text-danger">{error}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {on || view === 'blocked'
          ? <Button variant="outline" disabled={!!busy} onClick={() => setUsed(false)}>Done</Button>
          : <Button disabled={!!busy || !online} onClick={() => { setUsed(true); void turnOn() }}>{busy === 'on' ? 'Turning on…' : error ? 'Try again' : 'Turn on alerts'}</Button>}
        {!on && view !== 'blocked' && <Button variant="ghost" className="text-muted-foreground" disabled={!!busy} onClick={() => { remember(LATER, String(now + WEEK)); setLater(true); setUsed(false) }}>Later</Button>}
      </div>
    </section>
  )
}
