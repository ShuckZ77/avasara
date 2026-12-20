import { useState } from 'react'
import { Download, Info, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { bookingFunnel, clearEvents, eventCounts, readEvents } from '@/lib/analytics'

const pct = (n: number) => `${Math.round(n * 100)}%`

/** Booking funnel from this browser's own events, for checking analytics while building. Hosts see their real numbers in Insights. */
export function Stats() {
  const [events, setEvents] = useState(readEvents)
  const funnel = bookingFunnel(events)
  const counts = eventCounts(events)
  const sessions = new Set(events.map((e) => e.session)).size

  function exportJson() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(events, null, 2)], { type: 'application/json' }))
    Object.assign(document.createElement('a'), { href: url, download: 'avasara-events.json' }).click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex min-h-svh flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-[clamp(16px,4vw,32px)] py-10">
        <h1 className="text-3xl">Booking funnel</h1>
        <p className="mt-3 flex items-start gap-2 rounded-xl border border-line bg-action-tint/60 p-3 text-[14px]">
          <Info className="mt-0.5 size-4 shrink-0 text-accent-ink" strokeWidth={1.5} aria-hidden="true" />
          Events from this browser only ({events.length} events, {sessions} {sessions === 1 ? 'visit' : 'visits'}). It's a check for developers: hosts see their real numbers in Insights. No personal data is recorded.
        </p>

        <ol className="mt-8 grid gap-4" aria-label="Funnel steps">
          {funnel.map((s, i) => (
            <li key={s.event}>
              <div className="flex items-baseline justify-between gap-3 text-[14.5px]">
                <span className="font-semibold">{i + 1}. {s.label}</span>
                <span className="tabular text-muted-foreground">
                  {s.sessions} {s.sessions === 1 ? 'visit' : 'visits'}
                  {i > 0 && <> · {pct(s.ofPrevious)} of previous</>}
                </span>
              </div>
              <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-muted" role="presentation">
                <div className="h-full rounded-full bg-action transition-[width] duration-500" style={{ width: pct(s.ofStart) }} />
              </div>
            </li>
          ))}
        </ol>
        {funnel[0].sessions === 0 && (
          <p className="mt-4 text-[14px] text-muted-foreground">No booking visits yet. Open a booking page and try it, then come back.</p>
        )}

        <h2 className="mt-12 text-xl">All events</h2>
        {counts.length === 0 ? (
          <p className="mt-2 text-[14px] text-muted-foreground">Nothing recorded yet.</p>
        ) : (
          <table className="mt-3 w-full text-[14px]">
            <thead>
              <tr className="border-b border-line text-left text-muted-foreground">
                <th className="py-2 font-medium">Event</th>
                <th className="py-2 text-right font-medium">Count</th>
              </tr>
            </thead>
            <tbody>
              {counts.map(([name, n]) => (
                <tr key={name} className="border-b border-line">
                  <td className="py-2 font-mono text-[13px]">{name}</td>
                  <td className="tabular py-2 text-right">{n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <div className="mt-6 flex flex-wrap gap-2">
          <Button variant="outline" onClick={exportJson} disabled={!events.length}><Download className="size-4" aria-hidden="true" />Export JSON</Button>
          <Button variant="outline" onClick={() => { clearEvents(); setEvents([]) }} disabled={!events.length}><Trash2 className="size-4" aria-hidden="true" />Clear</Button>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
