import { Suspense, lazy, useEffect, useRef, useState, type CSSProperties } from 'react'
import { CalendarClock, Check, Clock, Code, Copy, ExternalLink, Info, MessageCircle, Video } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import type { HostAccount } from '@core/model.ts'
import { Button } from '@/components/ui/button'
import { getStore, type HostBooking } from '@/data/store'
import { Tip } from '@/components/ui/tip'
import { useCopy } from '@/hooks/useCopy'
import { useGoogle } from '@/hooks/useGoogle'
import { useHostArea } from '@/hooks/useHostArea'
import { useMyBookings } from '@/hooks/useMyBookings'
import { useNow } from '@/hooks/useNow'
import { useSchema } from '@/hooks/useSchema'
import { toZoned } from '@core/tz.ts'
import { track } from '@/lib/analytics'
import { upcoming } from '@/lib/agenda'
import { cn } from '@/lib/utils'
import { shareOnWhatsApp } from '@/lib/host-messages'
import { hoursLine } from '@/lib/hours'
import { linkFor } from '@/lib/links'
import { isLater, nextStep, putOff } from '@/lib/next-step'
import { forgetLinkState } from '@/lib/routing'
import { AlertsCard } from '@/components/host/AlertsCard'
import { AlertsStep } from '@/components/host/AlertsStep'
import { useAlerts } from '@/hooks/useAlerts'
import { CalendarCard } from '@/components/host/CalendarCard'
import { NextStep } from '@/components/host/NextStep'
import { ShareKit } from '@/components/host/ShareKit'
import { TodayTomorrow } from '@/components/host/TodayTomorrow'

const OfferTimes = lazy(() => import('@/components/host/OfferTimes').then((m) => ({ default: m.OfferTimes })))

/** Home, in the owner's order (2 Jan 2027): the next step, the link, the next meetings, Google, and the setup at a glance. */
export function Dashboard() {
  const { host } = useHostArea()
  const location = useLocation()
  const bookings = useMyBookings()
  const google = useGoogle(host.profile.handle)
  const alerts = useAlerts()
  const addresses = (useSchema() ?? 0) >= 15
  const [, setPutOff] = useState(0) // "Later" is kept on the device; this only shows it
  const { welcome, connected, unsaved } = (location.state ?? {}) as { welcome?: boolean; connected?: boolean; unsaved?: string[] }
  const at = (n: number) => ({ '--d': n }) as CSSProperties
  const step = nextStep({ cloud: google.cloud, status: google.status, eventTypes: host.eventTypes, addresses, bookings: bookings.items && bookings.items.length, later: isLater })
  useEffect(() => { if (location.state) forgetLinkState() }, [location.state])
  // A press that finishes a step takes its button away: go on from what comes next.
  const pressed = useRef(false)
  useEffect(() => {
    if (pressed.current) (document.getElementById('h-next') ?? document.getElementById('h-link'))?.focus()
    pressed.current = false
  }, [step?.kind])

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <Greeting welcome={!!welcome} connected={!!connected} items={bookings.items} style={at(0)} />
      {unsaved?.length && <p role="alert" className="rounded-xl border border-warning/40 bg-warning-tint px-3 py-2.5 text-[14px] text-warning">We couldn't save your {unsaved.join(', ')}. Add {unsaved.join().match(/,| and /) ? 'them' : 'it'} in <Link to="/app/meetings">Meetings</Link>.</p>}
      {step && <NextStep key={step.kind} step={step} google={google} url={linkFor(host.profile.handle)} style={at(1)} onPress={() => { pressed.current = true }} onLater={() => { putOff(step.kind); setPutOff((n) => n + 1) }} />}
      {/* Last in line: only once nothing above is waiting, and we know how Google stands. */}
      {!step && !welcome && (!google.cloud || google.status) && !!bookings.items?.length && <AlertsStep {...alerts} />}
      <div className="stagger" style={at(2)}><LinkCard host={host} quiet={!!step} sharing={step?.kind === 'share'} /></div>
      <TodayTomorrow {...bookings} className="stagger" style={at(3)} />
      <div className="stagger" style={at(4)}><CalendarCard google={google} asked={step?.kind === 'connect'} /></div>
      <AlertsCard {...alerts} />
      <SetupCard host={host} style={at(5)} />
    </div>
  )
}

/** What guests can book and when, one line each. */
function SetupCard({ host, style }: { host: HostAccount; style: CSSProperties }) {
  const rows = [
    { Icon: Video, title: 'Meeting types', to: '/app/meetings', link: 'Edit', line: host.eventTypes.map((e) => (e.active ? e.title : `${e.title} (paused)`)).join(', ') },
    { Icon: Clock, title: 'Your hours', to: '/app/hours', link: 'Edit', line: hoursLine(host.availability.weekly) },
    { Icon: Code, title: 'Website and API', to: '/app/connect', link: 'Open', line: 'Put it on your site, or connect a CRM.' },
  ]
  return (
    <section aria-labelledby="h-setup" className="stagger rounded-2xl border border-line bg-surface p-5" style={style}>
      <h2 id="h-setup" className="font-sans text-[16px] font-semibold">Your setup</h2>
      <ul className="mt-2 divide-y divide-line">
        {rows.map(({ Icon, title, to, link, line }) => (
          <li key={to} className="flex items-center gap-3 py-3 last:pb-0">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-action-tint text-accent-ink"><Icon className="size-4" aria-hidden="true" /></span>
            <div className="min-w-0 flex-1">
              <p className="text-[14.5px] font-medium">{title}</p>
              <p className={cn('text-[13.5px] wrap-anywhere text-muted-foreground', to === '/app/meetings' && 'line-clamp-2')}>{line}</p>
            </div>
            <Link to={to} aria-label={`${link} ${title.toLowerCase().replace('api', 'API')}`} className="tap shrink-0 rounded-full px-2.5 py-1 text-[13px] font-medium transition-colors hover:bg-action-tint">{link}</Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Today's date, a hello, and one line about the day: what is left today, or when the next meeting is. */
function Greeting({ welcome, connected, items, style }: { welcome: boolean; connected: boolean; items: HostBooking[] | null; style: CSSProperties }) {
  const { host } = useHostArea()
  const now = useNow()
  const ready = useRef<HTMLHeadingElement>(null)
  useEffect(() => { ready.current?.focus() }, [])
  const tz = host.profile.timeZone
  const dateLine = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz }).format(now)
  if (welcome) {
    return (
      <header className="stagger flex items-center gap-3" style={style}>
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-success-tint"><Check className="size-5 text-success" aria-hidden="true" /></span>
        <div>
          <h1 ref={ready} tabIndex={-1} className="text-3xl outline-none">Your link is ready</h1>
          <p className="mt-0.5 text-[14.5px] text-muted-foreground">{connected ? 'Google Calendar is connected.' : 'Share it anywhere. Guests pick a free time and it shows up here.'}</p>
        </div>
      </header>
    )
  }
  const next = upcoming(items, now)
  const today = toZoned(new Date(now), tz).date
  const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: tz })
  const left = next.filter((b) => toZoned(b.start, tz).date === today)
  const line = items === null ? '' : left.length
    ? `${left.length} ${left.length === 1 ? 'meeting' : 'meetings'} left today. Next at ${time.format(left[0].start)}.`
    : next.length
      ? `Nothing more today. Next: ${new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'short', timeZone: tz }).format(next[0].start)}, ${time.format(next[0].start)}.`
      : 'Your link is open. New bookings show up here.'
  return (
    <header className="stagger" style={style}>
      <p className="text-[13px] font-medium text-gold-ink">{dateLine}</p>
      <h1 className="mt-1 text-3xl sm:text-4xl">Hi {host.profile.name.split(' ')[0]}</h1>
      <p className="mt-1.5 min-h-[22px] text-[14.5px] text-muted-foreground">{line && <span className="swap inline-block">{line}</span>}</p>
    </header>
  )
}

/** `quiet`: the next step above is the one gold button, so copying steps back. `sharing`: that step already has the WhatsApp button. */
function LinkCard({ host, quiet, sharing }: { host: HostAccount; quiet: boolean; sharing: boolean }) {
  const { copied, copy } = useCopy()
  const url = linkFor(host.profile.handle)
  const local = getStore().kind === 'local'
  const [offering, setOffering] = useState(false)

  const cut = url.lastIndexOf('/') + 1
  return (
    <section aria-labelledby="h-link" className="rounded-2xl border border-gold bg-surface p-5 sm:p-6">
      <h2 id="h-link" tabIndex={-1} className="outline-none font-sans text-[12px] font-semibold tracking-[0.14em] text-gold-ink uppercase">Your booking link</h2>
      {/* The address, with the part that is yours in full ink. */}
      <p className="mt-3 rounded-xl border border-line bg-paper px-4 py-3 text-[17px] sm:text-xl">
        <span className="break-all text-muted-foreground">{url.slice(0, cut).replace(/^https?:\/\//, '')}</span><span className="font-semibold whitespace-nowrap">{url.slice(cut)}</span>
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant={quiet ? 'default' : 'action'} onClick={() => copy(url)} aria-live="polite" className="active:scale-[0.97]">
          {copied ? <span key="c" className="swap inline-flex items-center gap-2"><Check className="size-4" aria-hidden="true" />Copied</span> : <span key="n" className="inline-flex items-center gap-2"><Copy className="size-4" aria-hidden="true" />Copy link</span>}
        </Button>
        {!sharing && <Button variant="outline" asChild>
          <a href={shareOnWhatsApp(url)} target="_blank" rel="noopener noreferrer" onClick={() => track('link_shared', { via: 'whatsapp' })} className="text-ink no-underline active:scale-[0.97]">
            <MessageCircle className="size-4" aria-hidden="true" />Share on WhatsApp
          </a>
        </Button>}
        <Tip text="See your page the way guests do"><Button variant="outline" asChild>
          <Link to={`/u/${host.profile.handle}`} onClick={() => track('link_shared', { via: 'open' })} className="text-ink no-underline active:scale-[0.97]">
            <ExternalLink className="size-4" aria-hidden="true" />See my page
          </Link>
        </Button></Tip>
        {host.eventTypes.some((e) => e.active) && <Button variant="outline" aria-expanded={offering} onClick={() => setOffering(!offering)}><CalendarClock className="size-4" aria-hidden="true" />Offer times</Button>}
      </div>
      {offering && <Suspense fallback={<div aria-busy="true" className="loading-in mt-4 h-48 rounded-xl bg-muted" />}><OfferTimes host={host} /></Suspense>}
      <ShareKit url={url} name={host.profile.name} handle={host.profile.handle} />
      {local && (
        <p className="mt-4 flex items-start gap-2 text-[13px] text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0 text-accent-ink" strokeWidth={1.5} aria-hidden="true" />
          <span>Local mode: this link works in this browser only. Once accounts are connected, it works for everyone.{import.meta.env.DEV && <> <Link to="/db" className="font-medium">See the local database</Link></>}</span>
        </p>
      )}
    </section>
  )
}
