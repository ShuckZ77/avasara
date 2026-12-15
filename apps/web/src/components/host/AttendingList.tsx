import { useEffect, useState } from 'react'
import { CalendarHeart, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { toZoned } from '@core/tz.ts'
import { LoadError } from '@/components/layout/LoadError'
import { messageOf } from '@/data/errors'
import { getStore, type GuestBooking } from '@/data/store'
import { detectTimeZone, timeFormatter, zoneLongName } from '@/lib/format'
import { cn } from '@/lib/utils'

/** Meetings this person booked with others, soonest first. Each opens its own page to join, move or cancel. */
export function AttendingList() {
  const [items, setItems] = useState<GuestBooking[] | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [older, setOlder] = useState(false)
  const [now] = useState(() => Date.now())
  const [tz] = useState(detectTimeZone)
  const local = getStore().kind === 'local'

  useEffect(() => {
    let alive = true
    getStore().listAttending().then((b) => { if (alive) { setItems(b); setError('') } }, (e) => { if (alive) setError(messageOf(e)) })
    return () => { alive = false }
  }, [attempt])

  if (error && !items) return <LoadError className="mt-6" message={error} onRetry={() => { setError(''); setAttempt((n) => n + 1) }} />
  if (!items) return <div aria-busy="true" aria-label="Loading your meetings" className="mt-6 grid animate-pulse gap-3">{[0, 1].map((i) => <div key={i} className="h-16 rounded-xl bg-muted" />)}</div>

  const byStart = (a: GuestBooking, b: GuestBooking) => a.start.getTime() - b.start.getTime()
  const next = items.filter((b) => b.status !== 'cancelled' && b.end.getTime() >= now).sort(byStart)
  const rest = items.filter((b) => !next.includes(b)).sort((a, b) => byStart(b, a))
  return (
    <div className="mt-6">
      {next.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line-strong px-6 py-10 text-center">
          <CalendarHeart className="mx-auto size-6 text-gold-ink" strokeWidth={1.5} aria-hidden="true" />
          <p className="mt-2 font-medium">Nothing to attend yet</p>
          <p className="mt-1 text-sm text-muted-foreground">When you book someone’s time with this email, it appears here.</p>
        </div>
      ) : <Rows items={next} tz={tz} now={now} />}
      {rest.length > 0 && (
        <div className="mt-5">
          <button type="button" aria-expanded={older} onClick={() => setOlder((o) => !o)} className="tap text-[14px] font-medium text-accent-ink">{older ? 'Hide past and cancelled' : `Past and cancelled (${rest.length})`}</button>
          {older && <div className="enter mt-3"><Rows items={rest} tz={tz} now={now} quiet /></div>}
        </div>
      )}
      <p className="mt-6 text-[13px] text-muted-foreground">
        Times in {zoneLongName(tz)}. {local ? 'Local mode shows everything booked in this browser.' : 'Booked with another email? Open the private link you got after booking.'}
      </p>
    </div>
  )
}

function Rows({ items, tz, now, quiet = false }: { items: GuestBooking[]; tz: string; now: number; quiet?: boolean }) {
  const time = timeFormatter(tz)
  const day = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: tz })
  const today = toZoned(new Date(now), tz).date
  return (
    <ul className="grid gap-2">
      {items.map((b) => {
        const cancelled = b.status === 'cancelled'
        const join = cancelled || quiet ? undefined : b.joinUrl ?? b.meetUrl
        return (
          <li key={b.id} className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border bg-surface px-4 py-3', quiet ? 'border-dashed border-line opacity-80' : 'border-line')}>
            <Link to={`/attending/${b.id}`} className="group flex min-w-0 flex-1 items-center gap-4 text-ink no-underline" aria-label={`${b.eventTitle} with ${b.hostName}, ${day.format(b.start)}, ${time.format(b.start)}. Details, move or cancel`}>
              <span className="tabular w-[5.5rem] shrink-0 text-[14px]">
                <span className="block text-[13px] text-muted-foreground">{toZoned(b.start, tz).date === today ? 'Today' : day.format(b.start)}</span>
                <span className="font-semibold">{time.format(b.start)}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn('block font-medium break-words', cancelled && 'line-through')}>{b.eventTitle} with {b.hostName}</span>
                <span className="block text-[13.5px] text-muted-foreground">{b.durationMin} min · {b.meeting}{cancelled && ' · Cancelled'}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-accent-ink transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
            {join && <a href={join} target="_blank" rel="noopener noreferrer" className="tap text-[14px] font-medium">Join</a>}
          </li>
        )
      })}
    </ul>
  )
}
