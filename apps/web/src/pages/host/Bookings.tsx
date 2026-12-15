import { useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { toZoned } from '@core/tz.ts'
import { AttendingList } from '@/components/host/AttendingList'
import { BookingItem } from '@/components/host/BookingItem'
import { LoadError } from '@/components/layout/LoadError'
import { messageOf } from '@/data/errors'
import { getStore, type HostBooking } from '@/data/store'
import { useConfirm } from '@/hooks/useConfirm'
import { useHostArea } from '@/hooks/useHostArea'
import { useMyBookings } from '@/hooks/useMyBookings'
import { cn } from '@/lib/utils'
import { EMPTY_CANCELLED, EMPTY_PAST, EMPTY_UPCOMING, useFunLine } from '@/lib/fun'

type Tab = 'upcoming' | 'past' | 'cancelled'

/** Two sides: people who booked you, and meetings you booked with others. */
export function Bookings() {
  const [params, setParams] = useSearchParams()
  const attending = params.get('show') === 'attending'
  const side = (on: boolean) => cn('rounded-[9px] px-3 py-1.5 text-[14px] transition-colors pointer-coarse:py-2.5', on ? 'bg-action-tint font-semibold text-ink' : 'text-muted-foreground hover:text-ink')
  return (
    <div className="enter">
      <h1 className="text-3xl">Bookings</h1>
      <div role="group" aria-label="Whose bookings" className="mt-4 inline-flex rounded-[12px] border border-line-strong p-0.5">
        <button type="button" aria-pressed={!attending} onClick={() => setParams({}, { replace: true })} className={side(!attending)}>Booked with me</button>
        <button type="button" aria-pressed={attending} onClick={() => setParams({ show: 'attending' }, { replace: true })} className={side(attending)}>I’m attending</button>
      </div>
      {attending
        ? <><p className="mt-3 text-[14.5px] text-muted-foreground">Meetings you booked with other people.</p><AttendingList /></>
        : <BookedWithMe />}
    </div>
  )
}

/** All of the host's bookings, grouped by day in the host's time zone. */
function BookedWithMe() {
  const { host } = useHostArea()
  const { items, error, reload } = useMyBookings()
  const [tab, setTab] = useState<Tab>('upcoming')
  const emptyUpcoming = useFunLine(EMPTY_UPCOMING), emptyPast = useFunLine(EMPTY_PAST), emptyCancelled = useFunLine(EMPTY_CANCELLED)
  const [cancelling, setCancelling] = useState<string | null>(null)
  const [ask, question] = useConfirm()
  const [cancelError, setCancelError] = useState('')
  const [now] = useState(() => Date.now())
  const tz = host.profile.timeZone

  const lists: Record<Tab, HostBooking[]> = {
    upcoming: (items ?? []).filter((b) => b.status !== 'cancelled' && b.end.getTime() >= now).sort((a, b) => a.start.getTime() - b.start.getTime()),
    past: (items ?? []).filter((b) => b.status !== 'cancelled' && b.end.getTime() < now),
    cancelled: (items ?? []).filter((b) => b.status === 'cancelled'),
  }
  const list = lists[tab]
  const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz })
  const groups = new Map<string, HostBooking[]>()
  for (const b of list) {
    const d = toZoned(b.start, tz).date
    groups.set(d, [...(groups.get(d) ?? []), b])
  }

  /** What the host wrote the last time they met this guest. */
  const shortFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', timeZone: tz })
  function lastTime(b: HostBooking) {
    const before = (items ?? []).filter((x) => x.hostNote && x.start < b.start && x.guestEmail.toLowerCase() === b.guestEmail.toLowerCase()).sort((x, y) => y.start.getTime() - x.start.getTime())[0]
    return before ? { day: shortFmt.format(before.start), text: before.hostNote! } : undefined
  }

  async function cancel(b: HostBooking) {
    if (cancelling) return // one at a time: no double clicks
    const note = getStore().kind === 'local' ? ' Let them know: in this local demo no email is sent.' : ' If it is in your Google Calendar, Google tells them.'
    if (!await ask({ title: 'Cancel this booking?', body: `${b.eventTitle} with ${b.guestName}. The time becomes free again.${note}`, yes: 'Cancel booking', no: 'Keep booking', danger: true })) return
    setCancelling(b.id)
    setCancelError('')
    try {
      await getStore().cancelBooking(b.id)
    } catch (e) {
      setCancelError(messageOf(e))
    } finally {
      setCancelling(null)
      reload()
    }
  }

  return (
    <div>
      <p className="mt-3 text-[14.5px] text-muted-foreground">People who booked you. To change what they can choose, go to <Link to="/app/meetings">Meetings</Link>.</p>
      {question}
      <div role="tablist" aria-label="Bookings" className="mt-4 flex gap-1.5">
        {(['upcoming', 'past', 'cancelled'] as Tab[]).map((t) => (
          <button key={t} role="tab" type="button" aria-selected={tab === t} onClick={() => setTab(t)}
            className={cn('rounded-full border px-3.5 py-1.5 pointer-coarse:py-2.5 text-[14px] capitalize transition-colors', tab === t ? 'border-accent-ink bg-action-tint font-semibold' : 'border-line-strong text-muted-foreground hover:text-ink')}>
            {t} <span className="tabular opacity-70">{items ? lists[t].length : ''}</span>
          </button>
        ))}
      </div>

      {/* A failed cancel, or a failed refresh of a list we already show. */}
      {(cancelError || (items !== null && error)) && <p role="alert" className="mt-4 text-[14px] text-danger">{cancelError || error}</p>}

      {error && items === null ? (
        <LoadError className="mt-6" message={error} onRetry={reload} />
      ) : items === null ? (
        <div aria-busy="true" className="mt-6 grid animate-pulse gap-3">{[0, 1, 2].map((i) => <div key={i} className="h-16 rounded-xl bg-muted" />)}</div>
      ) : list.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-line-strong px-6 py-12 text-center">
          <CalendarDays className="mx-auto size-6 text-gold-ink" strokeWidth={1.5} aria-hidden="true" />
          <p className="mt-2 font-medium">{tab === 'upcoming' ? 'No upcoming bookings' : tab === 'past' ? 'No past bookings yet' : 'No cancelled bookings'}</p>
          <p className="mt-1 text-sm text-muted-foreground">{tab === 'upcoming' ? emptyUpcoming : tab === 'past' ? emptyPast : emptyCancelled}</p>
        </div>
      ) : (
        <div className="mt-6 grid gap-6">
          {[...groups].map(([date, bs]) => (
            <section key={date} aria-label={dayFmt.format(bs[0].start)}>
              <h2 className="mb-2 font-sans text-[14px] font-semibold text-muted-foreground">{dayFmt.format(bs[0].start)}</h2>
              <ul className="grid gap-2">{bs.map((b) => <BookingItem key={b.id} b={b} timeZone={tz} lastTime={lastTime(b)} onCancel={tab === 'upcoming' ? cancel : undefined} remindAs={tab === 'upcoming' ? host.profile.name : undefined} />)}</ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
