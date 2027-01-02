import { useEffect, useRef, useState } from 'react'
import { CircleCheck, CircleHelp, TriangleAlert, WifiOff } from 'lucide-react'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { Button } from '@/components/ui/button'
import { cloudConfig } from '@/data/config'
import { detectTimeZone, timeFormatter } from '@/lib/format'
import { useReplacesStatic } from '@/lib/static-page'
import { checkHealth, OUTSIDE_CHECK_SINCE, pastProblems, PROBLEMS, SUPPORT_EMAIL, type Health } from '@/lib/status'
import { cn } from '@/lib/utils'

const ISSUES = 'https://github.com/ShuckZ77/Avasara/issues'
const MAIL = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Avasara help')}&body=${encodeURIComponent('What I was doing:\n\nWhat happened:\n\nMy booking link (optional):\n')}`

/** "static": the page made at build time, where nothing is checked. */
type State = Health | 'checking' | 'none' | 'static'
const SAYS: Record<Exclude<State, 'static'>, [headline: string, line?: string]> = {
  checking: ['Checking…'],
  ok: ['Everything is working'],
  google: ["Google Calendar isn't working with Avasara right now", 'Bookings are saved, but busy times may not be hidden and invites may not arrive.'],
  down: ['Booking has a problem right now', OUTSIDE_CHECK_SINCE ? 'We have been told.' : undefined],
  unknown: ["We can't check right now", 'This can be your connection or Avasara.'],
  offline: ["You're offline", 'Reconnect to check.'],
  none: ['This copy has no server to check.'],
}
const ROWS = ['Booking pages', 'Free times and bookings', 'Google Calendar']
const WORDS = { on: 'Working', off: 'Not working', ask: 'Checking', dark: 'Not known' }
const VALUES: Partial<Record<State, (keyof typeof WORDS)[]>> = {
  checking: ['ask', 'ask', 'ask'], ok: ['on', 'on', 'on'], google: ['on', 'on', 'off'], down: ['off', 'off', 'dark'], unknown: ['dark', 'dark', 'dark'], static: ['dark', 'dark', 'dark'],
}
const ICON = { ok: CircleCheck, google: TriangleAlert, down: TriangleAlert, unknown: CircleHelp, offline: WifiOff }
const TONE: Partial<Record<State, string>> = { ok: 'text-success', google: 'text-warning', down: 'text-danger' }

/** Is Avasara working, and how to get help. A static file, so it opens when our server is down. */
export function Status() {
  useReplacesStatic()
  const config = cloudConfig()
  const [state, setState] = useState<State>(typeof window === 'undefined' ? 'static' : config ? 'checking' : 'none')
  const [at, setAt] = useState<Date | null>(null)
  const [tries, setTries] = useState(0)
  const cloud = useRef(config)
  useEffect(() => {
    if (!cloud.current) return
    let alive = true
    void checkHealth(cloud.current).then((h) => { if (alive) { setState(h); setAt(new Date()) } })
    return () => { alive = false }
  }, [tries])
  const again = () => { if (state !== 'checking') { setState('checking'); setTries((n) => n + 1) } }

  const [headline, line] = state === 'static' ? [] : SAYS[state]
  const Icon = ICON[state as keyof typeof ICON]
  const values = VALUES[state]
  const past = pastProblems(PROBLEMS, OUTSIDE_CHECK_SINCE)
  return (
    <div className="flex min-h-svh flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-xl flex-1 px-[clamp(16px,4vw,32px)] py-10">
        <h1 className="text-4xl">Help and status</h1>
        <div className="mt-6 flex items-start gap-2.5">
          {Icon && <Icon className={cn('mt-0.5 size-6 shrink-0', TONE[state] ?? 'text-muted-foreground')} aria-hidden="true" />}
          <div className="min-w-0">
            <p role="status" className={cn('text-[20px] leading-snug font-semibold', TONE[state])}>{headline}</p>
            {line && <p className="mt-1 text-[15px] text-muted-foreground">{line}</p>}
          </div>
        </div>
        {config && state !== 'static' && (
          <p className="mt-2 text-[14px] text-muted-foreground">
            {at && state !== 'checking' && <>Checked at {timeFormatter(detectTimeZone()).format(at)} · </>}
            <button type="button" onClick={again} className="tap font-medium text-accent-ink hover:underline">Check again</button>
          </p>
        )}
        {values && (
          <dl className="mt-6 divide-y divide-line border-y border-line text-[15px]">
            {ROWS.map((name, i) => (
              <div key={name} className="flex justify-between gap-4 py-3">
                <dt>{name}</dt>
                <dd className={cn('font-medium', values[i] === 'on' ? 'text-success' : values[i] === 'off' ? 'text-danger' : 'text-muted-foreground')}>{WORDS[values[i]]}</dd>
              </div>
            ))}
          </dl>
        )}
        {past.length > 0 && <>
          <h2 className="mt-10 text-2xl">Past problems</h2>
          <ul className="mt-2 grid gap-2 text-[15px]">{past.map((p) => <li key={p}>{p}</li>)}</ul>
        </>}

        <h2 className="mt-10 text-2xl">Need help?</h2>
        <p className="mt-2 text-[15px]">Write to us and say what you were doing.</p>
        <p className="mt-1 text-[15px]"><a href={MAIL} className="break-all">{SUPPORT_EMAIL}</a></p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button asChild><a href={MAIL} className="text-primary-foreground no-underline">Email support</a></Button>
          <Button variant="outline" asChild><a href={ISSUES} target="_blank" rel="noopener noreferrer" className="text-ink no-underline">Report on GitHub</a></Button>
        </div>
        <p className="mt-3 text-[13.5px] text-muted-foreground">GitHub is public. Don't post names, phone numbers or private links.</p>
      </main>
      <SiteFooter />
    </div>
  )
}
