import { useState, type CSSProperties } from 'react'
import { ArrowRight, CalendarDays, Check, Clock, Code, Copy, ExternalLink, Info, MessageCircle, Video } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import type { HostAccount } from '@core/model.ts'
import { Button } from '@/components/ui/button'
import { getStore, type HostBooking } from '@/data/store'
import { Tip } from '@/components/ui/tip'
import { useHostArea } from '@/hooks/useHostArea'
import { useMyBookings } from '@/hooks/useMyBookings'
import { BookingItem } from '@/components/host/BookingItem'
import { toZoned } from '@core/tz.ts'
import { track } from '@/lib/analytics'
import { zoneLongName } from '@/lib/format'
import { linkFor } from '@/lib/links'
import { tagged } from '@/lib/source'
import { LoadError } from '@/components/layout/LoadError'
import { cn } from '@/lib/utils'
import { AlertsCard } from '@/components/host/AlertsCard'
import { AlertsStep } from '@/components/host/AlertsStep'
import { useAlerts } from '@/hooks/useAlerts'
import { useNewMark } from '@/lib/new-mark'
import { CalendarCard } from '@/components/host/CalendarCard'
import { RoomCard } from '@/components/host/RoomCard'
import { ShareKit } from '@/components/host/ShareKit'
import { EMPTY_UPCOMING, useFunLine } from '@/lib/fun'

const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const fmt = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, 0, 1, h % 24, m)))
}

/** Home. Right after setup: the link first (it is the product). Every visit after that: the next meetings first,
 *  because that is what a returning host comes for; then the link, connections, and the setup at a glance. */
export function Dashboard() {
  const { host } = useHostArea()
  const location = useLocation()
  const bookings = useMyBookings()
  const alerts = useAlerts()
  const { welcome, noAddress } = (location.state ?? {}) as { welcome?: boolean; noAddress?: boolean }
  // Order of arrival: with welcome the bookings move to the end, so everything else moves up one.
  const at = (n: number) => ({ '--d': welcome && n > 1 ? n - 1 : n }) as CSSProperties

  return (
    <div className="grid gap-6">
      <Greeting welcome={!!welcome} items={bookings.items} style={at(0)} />
      {noAddress && <p role="alert" className="rounded-xl border border-warning/40 bg-warning-tint px-3 py-2.5 text-[14px] text-warning">We couldn't save your address. Add it in <Link to="/app/meetings">Meetings</Link>.</p>}
      {!welcome && !!bookings.items?.length && <AlertsStep {...alerts} />}
      {!welcome && <UpcomingPreview {...bookings} className="stagger" style={at(1)} />}
      <div className="stagger" style={at(2)}><LinkCard host={host} /></div>

      <section aria-label="Connected" className="stagger grid gap-3" style={at(3)}>
        <SectionLabel>Connected</SectionLabel>
        <CalendarCard />
        <AlertsCard {...alerts} />
        <Link to="/app/connect" className="group flex items-center gap-4 rounded-2xl border border-line bg-surface p-4 text-ink no-underline transition-[border-color,transform] duration-200 hover:border-gold active:scale-[0.99] sm:p-5">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-action-tint text-accent-ink"><Code className="size-5" aria-hidden="true" /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">Put it on your website</span>
            <span className="block text-[14px] text-muted-foreground">Two lines of code. Or connect your CRM with an API key.</span>
          </span>
          <ArrowRight className="size-5 shrink-0 text-accent-ink transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
        </Link>
      </section>

      <section aria-label="Your setup" className="stagger grid gap-3" style={at(4)}>
        <SectionLabel>Your setup</SectionLabel>
        <div className="grid gap-4 lg:grid-cols-2">
          <section aria-labelledby="h-types" className="rounded-2xl border border-line bg-surface p-5">
            <CardHead id="h-types" Icon={Video} title="Meeting types" to="/app/meetings" />
            <ul className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2">
              {host.eventTypes.map((e) => (
                <li key={e.id} className={cn('flex items-center gap-3 rounded-xl border border-line px-3 py-2.5 text-[14px] transition-colors hover:border-gold', !e.active && 'opacity-60')}>
                  <span className={cn('size-2 shrink-0 rounded-full', e.active ? 'bg-success' : 'bg-line-strong')} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate font-medium">{e.title}{!e.active && <span className="font-normal text-muted-foreground"> · paused</span>}</span>
                  <span className="tabular shrink-0 text-muted-foreground">{e.durationMin} min</span>
                </li>
              ))}
            </ul>
          </section>
          <HoursCard host={host} />
        </div>
      </section>

      {welcome && <UpcomingPreview {...bookings} className="stagger" style={at(6)} />}
      <div className="stagger" style={at(7)}><RoomCard bookings={bookings.items} meetingTypes={host.eventTypes.length} /></div>
    </div>
  )
}

/** Small spaced caps that group the cards below it. */
function SectionLabel({ children }: { children: string }) {
  return <p className="mt-2 text-[12px] font-semibold tracking-[0.14em] text-gold-ink uppercase">{children}</p>
}

function CardHead({ id, Icon, title, to, link = 'Edit' }: { id: string; Icon: typeof Video; title: string; to: string; link?: string }) {
  return (
    <h2 id={id} className="flex items-center gap-2.5 font-sans text-[16px] font-semibold">
      <span className="grid size-8 place-items-center rounded-lg bg-action-tint text-accent-ink"><Icon className="size-4" aria-hidden="true" /></span>
      {title}
      <Link to={to} className="tap ml-auto rounded-full px-2.5 py-1 text-[13px] font-medium transition-colors hover:bg-action-tint">{link}</Link>
    </h2>
  )
}

/** Today's date, a hello, and one line about the day: what is left today, or when the next meeting is. */
function Greeting({ welcome, items, style }: { welcome: boolean; items: HostBooking[] | null; style: CSSProperties }) {
  const { host } = useHostArea()
  const [now] = useState(() => Date.now())
  const tz = host.profile.timeZone
  const dateLine = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz }).format(now)
  if (welcome) {
    return (
      <header className="stagger flex items-center gap-3" style={style}>
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-success-tint"><Check className="size-5 text-success" aria-hidden="true" /></span>
        <div>
          <h1 className="text-3xl">Your link is ready</h1>
          <p className="mt-0.5 text-[14.5px] text-muted-foreground">Share it anywhere. Guests pick a free time and it shows up here.</p>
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

/** Bookings still to come, soonest first. */
function upcoming(items: HostBooking[] | null, now: number) {
  return (items ?? []).filter((b) => b.status !== 'cancelled' && b.end.getTime() >= now).sort((a, b) => a.start.getTime() - b.start.getTime())
}

/** The week at a glance; today is marked. */
function HoursCard({ host }: { host: HostAccount }) {
  const [today] = useState(() => toZoned(new Date(), host.profile.timeZone).weekday)
  return (
    <section aria-labelledby="h-hours" className="rounded-2xl border border-line bg-surface p-5">
      <CardHead id="h-hours" Icon={Clock} title="Your hours" to="/app/hours" />
      <ul className="mt-3 grid gap-0.5 text-[14px]">
        {[1, 2, 3, 4, 5, 6, 0].map((d) => {
          const h = host.availability.weekly.filter((w) => w.weekday === d)
          return (
            <li key={d} className={cn('flex justify-between gap-3 rounded-lg px-2.5 py-1', d === today && 'bg-action-tint')}>
              <span className="font-medium">{DAY_SHORT[d]}{d === today && <span className="sr-only"> (today)</span>}</span>
              <span className={cn('tabular text-right', h.length ? 'text-ink' : 'text-muted-foreground')}>{h.length ? h.map((w) => `${fmt(w.start)}–${fmt(w.end)}`).join(', ') : 'Off'}</span>
            </li>
          )
        })}
      </ul>
      <p className="mt-3 px-2.5 text-[13px] text-muted-foreground">Times in {zoneLongName(host.profile.timeZone)}</p>
    </section>
  )
}

function LinkCard({ host }: { host: HostAccount }) {
  const [copied, setCopied] = useState(false)
  const url = linkFor(host.profile.handle)
  const local = getStore().kind === 'local'
  // WhatsApp click-to-chat with prefilled text: https://faq.whatsapp.com/5913398998672934
  const wa = `https://wa.me/?text=${encodeURIComponent(`Book a time with me here: ${tagged(url, 'whatsapp')}`)}`

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
      track('link_shared', { via: 'copy' })
    } catch {
      window.prompt('Copy your link:', url)
    }
  }

  const cut = url.lastIndexOf('/') + 1
  return (
    <section aria-labelledby="h-link" className="rounded-2xl border border-gold bg-surface p-5 sm:p-6">
      <h2 id="h-link" className="font-sans text-[12px] font-semibold tracking-[0.14em] text-gold-ink uppercase">Your booking link</h2>
      {/* The address, with the part that is yours in full ink. */}
      <p className="mt-3 rounded-xl border border-line bg-paper px-4 py-3 text-[17px] sm:text-xl">
        <span className="break-all text-muted-foreground">{url.slice(0, cut).replace(/^https?:\/\//, '')}</span><span className="font-semibold whitespace-nowrap">{url.slice(cut)}</span>
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="action" onClick={copy} aria-live="polite" className="active:scale-[0.97]">
          {copied ? <span key="c" className="swap inline-flex items-center gap-2"><Check className="size-4" aria-hidden="true" />Copied</span> : <span key="n" className="inline-flex items-center gap-2"><Copy className="size-4" aria-hidden="true" />Copy link</span>}
        </Button>
        <Button variant="outline" asChild>
          <a href={wa} target="_blank" rel="noopener noreferrer" onClick={() => track('link_shared', { via: 'whatsapp' })} className="text-ink no-underline active:scale-[0.97]">
            <MessageCircle className="size-4" aria-hidden="true" />Share on WhatsApp
          </a>
        </Button>
        <Tip text="See your page the way guests do"><Button variant="outline" asChild>
          <Link to={`/u/${host.profile.handle}`} onClick={() => track('link_shared', { via: 'open' })} className="text-ink no-underline active:scale-[0.97]">
            <ExternalLink className="size-4" aria-hidden="true" />See my page
          </Link>
        </Button></Tip>
      </div>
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

/** Next three bookings, with a link to the full list. */
function UpcomingPreview({ items, error, reload, className, style }: ReturnType<typeof useMyBookings> & { className?: string; style?: CSSProperties }) {
  const { host } = useHostArea()
  const emptyLine = useFunLine(EMPTY_UPCOMING)
  const [now] = useState(() => Date.now())
  const tz = host.profile.timeZone
  const next = upcoming(items, now)
  const isNew = useNewMark(host.profile.id, items, next.slice(0, 3))
  const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: tz })
  const dayOf = (b: HostBooking) => toZoned(b.start, tz).date
  const today = toZoned(new Date(now), tz).date
  return (
    <section aria-labelledby="h-bookings" className={cn('rounded-2xl border border-line bg-surface p-5', className)} style={style}>
      <h2 id="h-bookings" className="flex items-center gap-2.5 font-sans text-[16px] font-semibold">
        <span className="grid size-8 place-items-center rounded-lg bg-action-tint text-accent-ink"><CalendarDays className="size-4" aria-hidden="true" /></span>Upcoming
        {next.length > 0 && <span className="tabular swap rounded-full bg-action-tint px-2 text-[12.5px]">{next.length}</span>}
        <Link to="/app/bookings" className="tap ml-auto rounded-full px-2.5 py-1 text-[13px] font-medium transition-colors hover:bg-action-tint">See all</Link>
      </h2>
      {error && items === null ? (
        <LoadError className="mt-3" message={error} onRetry={reload} />
      ) : items === null ? (
        <div aria-busy="true" className="loading-in mt-3 h-14 rounded-xl bg-muted" />
      ) : next.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No upcoming bookings. <span className="text-accent-ink">{emptyLine}</span></p>
      ) : (
        <div className="mt-3 grid gap-2">
          {next.slice(0, 3).map((b, i, shown) => (
            <div key={b.id} className="stagger" style={{ '--d': i + 1 } as CSSProperties}>
              {/* Each day is named once, above its first meeting. */}
              {(i === 0 || dayOf(shown[i - 1]) !== dayOf(b)) && <p className={cn('mb-1 text-[12.5px] font-medium text-muted-foreground', i > 0 && 'mt-2')}>{dayOf(b) === today ? 'Today' : dayFmt.format(b.start)}</p>}
              <ul><BookingItem b={b} timeZone={tz} isNew={isNew(b)} compact /></ul>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
