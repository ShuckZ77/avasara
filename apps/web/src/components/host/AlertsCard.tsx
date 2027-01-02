import { useState } from 'react'
import { BellRing } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { AlertsState } from '@/hooks/useAlerts'
import { cn } from '@/lib/utils'

type View = NonNullable<AlertsState['view']>
const ON = ['On', 'bg-success-tint text-success'], OFF = ['Off', 'bg-muted text-muted-foreground'], NEEDS = ['Needs you', 'bg-danger-tint text-danger']
const PILL: Record<View, string[]> = { checking: ['Checking', OFF[1]], on: ON, off: OFF, iphone: OFF, unsupported: OFF, blocked: NEEDS, stopped: NEEDS }
const TEXT: Record<Exclude<View, 'checking'>, string> = {
  on: 'This device gets alerts.',
  off: 'An alert the moment someone books, moves or cancels.',
  iphone: 'On iPhone, alerts work after you add Avasara to your Home Screen.',
  unsupported: "This browser can't show alerts. Try Chrome or Edge, or use Google's reminders above.",
  blocked: 'Alerts are blocked in this browser. Open the site settings next to the address, allow notifications, then come back.',
  stopped: 'Alerts stopped on this device. Turn them on again.',
}

/** My Home: booking alerts on this phone or computer. Not in the Google card: these come from Avasara itself. */
export function AlertsCard({ view, others, busy, note, error, online, check, test, turnOn, turnOff }: AlertsState) {
  const [steps, setSteps] = useState(false)
  if (!view) return null
  const [label, pill] = PILL[view]
  const off = !!busy || !online
  return (
    <section aria-labelledby="h-alerts" className="enter grid grid-cols-[auto_1fr] gap-x-4 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <span className={cn('grid size-11 place-items-center rounded-xl', view === 'on' ? 'bg-success-tint text-success' : 'bg-action-tint text-accent-ink')}><BellRing className="size-5" aria-hidden="true" /></span>
      <div className="flex min-h-11 min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
        <h2 id="h-alerts" className="font-sans text-[15px] font-semibold">Alerts on this device</h2>
        <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold', pill)}><span className="size-1.5 rounded-full bg-current" aria-hidden="true" />{label}</span>
      </div>
      <div className="col-span-2 mt-2 min-w-0 text-[14px] leading-relaxed sm:col-span-1 sm:col-start-2 sm:mt-0">
        {view === 'checking' ? <div aria-busy="true" className="loading-in my-1 h-4 w-3/4 rounded bg-muted" /> : (
          <>
            <p className="text-muted-foreground">{busy === 'asking' ? 'Your browser is asking. Choose Allow.' : TEXT[view]}{view === 'on' && others > 0 && ` Also on for ${others} other ${others === 1 ? 'device' : 'devices'}.`}</p>
            {(view === 'off' || view === 'stopped') && <Button variant="outline" className="mt-3" disabled={off} onClick={turnOn}>{busy === 'on' ? 'Turning on…' : 'Turn on alerts'}</Button>}
            {view === 'on' && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="outline" disabled={off} onClick={test}>{busy === 'test' ? 'Sending…' : 'Send a test'}</Button>
                <Button variant="ghost" disabled={off} onClick={turnOff} className="text-muted-foreground">{busy === 'off' ? 'Turning off…' : 'Turn off'}</Button>
              </div>
            )}
            {view === 'blocked' && <Button variant="outline" className="mt-3" disabled={off} onClick={check}>Check again</Button>}
            {view === 'iphone' && <Button variant="outline" className="mt-3" aria-expanded={steps} aria-controls="alerts-steps" onClick={() => setSteps((s) => !s)}>Show me how</Button>}
            {view === 'iphone' && steps && (
              // https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios
              <div id="alerts-steps" className="enter mt-3">
                <ol className="grid list-decimal gap-1.5 pl-5">
                  <li>In Safari, tap Share. In some layouts it is inside the page menu.</li>
                  <li>Scroll down and tap Add to Home Screen.</li>
                  <li>Keep Open as Web App on, then tap Add.</li>
                  <li>Open Avasara from your Home Screen and turn on alerts there.</li>
                </ol>
                <p className="mt-2 text-[13px] text-muted-foreground">You may need to sign in once more. Needs iOS 16.4 or later.</p>
              </div>
            )}
            <p role="status" className="text-[13.5px] text-success not-empty:mt-2">{note}</p>
            {(!online || error) && <p role="alert" className="mt-2 text-[13.5px] text-danger">{online ? error : "You're offline. Reconnect to change this."}</p>}
            {(view === 'on' || view === 'off' || view === 'stopped') && <p className="mt-2 text-[13px] text-muted-foreground">Guest names can show on your lock screen.</p>}
          </>
        )}
      </div>
    </section>
  )
}
