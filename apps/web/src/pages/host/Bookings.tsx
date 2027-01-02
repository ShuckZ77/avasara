import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, CalendarDays, Check } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { toZoned } from '@core/tz.ts'
import { AttendingList } from '@/components/host/AttendingList'
import { BookingItem } from '@/components/host/BookingItem'
import { TellGuest } from '@/components/host/TellGuest'
import { LoadError } from '@/components/layout/LoadError'
import { messageOf } from '@/data/errors'
import { getStore, type DataStore, type GuestBooking, type HostBooking } from '@/data/store'
import { GuestStoreContext, type GuestStore } from '@/data/guest-store'
import { Button } from '@/components/ui/button'
import { firstName } from '@/lib/first-name'
import { notMarked } from '@/lib/agenda'
import { timeFormatter } from '@/lib/format'
import { cancelledText, movedText } from '@/lib/host-messages'
import { linkFor } from '@/lib/links'
import { useNewMark } from '@/lib/new-mark'
import { Reschedule } from '@/pages/ManageBooking'
import { useComingLinks } from '@/hooks/useComingLinks'
import { useConfirm } from '@/hooks/useConfirm'
import { useHostArea } from '@/hooks/useHostArea'
import { useMyBookings } from '@/hooks/useMyBookings'
import { useRemovedInGoogle } from '@/hooks/useRemovedInGoogle'
import { useNow } from '@/hooks/useNow'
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
  const { items: saved, error, reload } = useMyBookings()
  const coming = useComingLinks(saved)
  const [marks, setMarks] = useState<Record<string, boolean | null>>({}) // made here, on top of the list
  const items = useMemo(() => saved && saved.map((b) => (b.id in marks ? { ...b, attended: marks[b.id] } : b)), [saved, marks])
  const [only, setOnly] = useState<Set<string> | null>(null) // "Show only these": kept as they were, so a marked one stays in view
  const [chosen, setTab] = useState<Tab>()
  const emptyUpcoming = useFunLine(EMPTY_UPCOMING), emptyPast = useFunLine(EMPTY_PAST), emptyCancelled = useFunLine(EMPTY_CANCELLED)
  const [cancelling, setCancelling] = useState<string | null>(null)
  const [ask, question] = useConfirm()
  const [cancelError, setCancelError] = useState('')
  const [justCancelled, setJustCancelled] = useState<HostBooking | null>(null)
  const [now] = useState(() => Date.now()) // the tabs stay as they were, so no card jumps away while a note is typed
  const clock = useNow() // has it started?
  const tz = host.profile.timeZone

  const lists: Record<Tab, HostBooking[]> = {
    upcoming: (items ?? []).filter((b) => b.status !== 'cancelled' && b.end.getTime() >= now).sort((a, b) => a.start.getTime() - b.start.getTime()),
    past: (items ?? []).filter((b) => b.status !== 'cancelled' && b.end.getTime() < now),
    cancelled: (items ?? []).filter((b) => b.status === 'cancelled'),
  }
  const removed = useRemovedInGoogle(lists.upcoming.length > 0)
  // A tapped alert opens ?b=<booking>: its tab, outlined. Then the address is plain again, so a reload starts fresh.
  const [params, setParams] = useSearchParams()
  const [wanted] = useState(() => params.get('b'))
  const found = wanted ? items?.find((b) => b.id === wanted) : undefined
  useEffect(() => { if (wanted && items) setParams({}, { replace: true }) }, [wanted, items, setParams])
  const tab = chosen ?? (found && (Object.keys(lists) as Tab[]).find((t) => lists[t].includes(found))) ?? 'upcoming'
  const list = tab === 'past' && only ? lists.past.filter((b) => only.has(b.id)) : lists[tab]
  const open = tab === 'past' ? notMarked(items, now) : []
  const isNew = useNewMark(host.profile.id, items)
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

  async function mark(b: HostBooking, came: boolean | null) {
    setMarks((m) => ({ ...m, [b.id]: came }))
    try {
      await getStore().markAttended(b.id, came)
    } catch (e) {
      setMarks((m) => ({ ...m, [b.id]: b.attended! }))
      throw e
    }
  }

  async function cancel(b: HostBooking) {
    if (cancelling) return // one at a time: no double clicks
    const note = removed.includes(b.id) ? ' It is already gone from your Google Calendar. Next, you get a message to send them.'
      : getStore().kind === 'local' ? ' Let them know: in this local demo no email is sent.' : ' If it is in your Google Calendar, Google tells them.'
    if (!await ask({ title: 'Cancel this booking?', body: `${b.eventTitle} with ${b.guestName}. The time becomes free again.${note}`, yes: 'Cancel booking', no: 'Keep booking', danger: true })) return
    setCancelling(b.id)
    setCancelError('')
    try {
      await getStore().cancelBooking(b.id)
      setTab(tab) // stay here, also when this booking came from an alert
      setJustCancelled(b)
    } catch (e) {
      setCancelError(messageOf(e))
    } finally {
      setCancelling(null)
      reload()
    }
  }

  return (
    <div>
      <p className="mt-3 text-[14.5px] text-muted-foreground">People who booked you. To change what they can choose, go to <Link to="/app/meetings" className="underline underline-offset-2">Meetings</Link>.</p>
      {question}
      <div role="tablist" aria-label="Bookings" className="mt-4 flex flex-wrap gap-1.5">
        {(['upcoming', 'past', 'cancelled'] as Tab[]).map((t) => (
          <button key={t} role="tab" type="button" aria-selected={tab === t} onClick={() => { setTab(t); setOnly(null) }}
            className={cn('whitespace-nowrap rounded-full border px-3.5 py-1.5 pointer-coarse:py-2.5 text-[14px] capitalize transition-colors', tab === t ? 'border-accent-ink bg-action-tint font-semibold' : 'border-line-strong text-muted-foreground hover:text-ink')}>
            {t} <span className="tabular opacity-70">{items ? lists[t].length : ''}</span>
          </button>
        ))}
      </div>

      {justCancelled && (
        <div role="status" className="mt-4 rounded-xl border border-line bg-surface px-4 py-3 text-[14px]">
          <p className="font-medium">Cancelled {justCancelled.guestName}’s {justCancelled.eventTitle}. The time is free again.</p>
          <TellGuest b={justCancelled} timeZone={tz} text={cancelledText(justCancelled, host.profile.name, tz, linkFor(host.profile.handle))} subject={`Cancelled: ${justCancelled.eventTitle}`} />
        </div>
      )}
      {wanted && items && !found && <p role="alert" className="mt-4 text-[14px] text-danger">That booking was not found.</p>}
      {/* A failed cancel, or a failed refresh of a list we already show. */}
      {(cancelError || (items !== null && error)) && <p role="alert" className="mt-4 text-[14px] text-danger">{cancelError || error}</p>}

      {(open.length > 0 || (tab === 'past' && only)) && (
        <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-muted-foreground">
          <span role="status">{open.length ? `${open.length} ${open.length === 1 ? 'meeting' : 'meetings'} not marked yet.` : 'All marked.'}</span>
          <button type="button" onClick={() => setOnly(only ? null : new Set(open.map((b) => b.id)))} className="tap font-medium text-accent-ink hover:underline">{only ? 'Show all' : 'Show only these'}</button>
        </p>
      )}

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
              <ul className="grid gap-2">
                {bs.map((b) => (
                  <BookingItem
                    key={b.id}
                    b={b}
                    timeZone={tz}
                    isNew={isNew(b)}
                    found={b === found}
                    removed={removed.includes(b.id)}
                    lastTime={lastTime(b)}
                    onCancel={tab === 'upcoming' ? cancel : undefined}
                    remindAs={b.start.getTime() > clock ? host.profile.name : undefined}
                    coming={coming[b.id]}
                    onMark={b.attended !== undefined && b.status === 'confirmed' && b.start.getTime() <= clock ? mark : undefined}
                    over={tab === 'past'}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

/** The host moves one of their own bookings: the guest's time picker, in the host's time zone, saved through
 *  host-actions "host-move" (same checks as the guest's move; Google moves the event and tells the guest). */
export function MoveBooking() {
  const { id = '' } = useParams()
  const { host } = useHostArea()
  const { items } = useMyBookings()
  const tz = host.profile.timeZone
  const [state, setState] = useState<{ b?: GuestBooking; error?: string }>({})
  const [moved, setMoved] = useState<GuestBooking | null>(null)
  const [tries, setTries] = useState(0)
  useEffect(() => {
    let alive = true
    getStore().myBooking(id).then((b) => { if (alive) setState({ b }) }, (e) => { if (alive) setState({ error: messageOf(e) }) })
    return () => { alive = false }
  }, [id, tries])
  // The guest's time picker asks its store for free times and for the move; here the move is the host's.
  const value = useMemo<GuestStore>(() => {
    const s = getStore()
    const asHost: Pick<DataStore, 'kind' | 'getFreeSlots' | 'getGuestBooking' | 'guestReschedule'> = {
      kind: s.kind, getFreeSlots: (q) => s.getFreeSlots(q), guestReschedule: (bid, _token, start) => s.moveMyBooking(bid, start),
      // Read after a lost answer: we can't tell if Google emailed the guest, so the host is asked to.
      getGuestBooking: async (bid) => ({ ...(await s.myBooking(bid)), invited: false }),
    }
    return { store: asHost as DataStore, base: '', signedIn: true }
  }, [])
  const hb = items?.find((x) => x.id === id) // the guest's contact details, for the message
  const when = (d: Date) => `${new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: tz }).format(d)}, ${timeFormatter(tz).format(d)}`
  const b = state.b

  return (
    <div className="enter max-w-2xl">
      <Link to="/app/bookings" className="tap mb-4 inline-flex items-center gap-1 text-[13.5px]"><ArrowLeft className="size-4" aria-hidden="true" />Bookings</Link>
      {state.error ? (
        <LoadError message={state.error} onRetry={() => setTries((n) => n + 1)} />
      ) : !b ? (
        <div aria-busy="true" className="h-48 animate-pulse rounded-2xl bg-muted" />
      ) : moved ? (
        <div role="status" className="rounded-2xl border border-line bg-surface p-5">
          <h1 className="flex items-center gap-2 text-2xl"><Check className="size-5 text-success" aria-hidden="true" />Moved to {when(moved.start)}</h1>
          <p className="mt-2 text-[14.5px] text-muted-foreground">{moved.invited ? `Google is emailing ${hb ? firstName(hb.guestName) : 'your guest'} the new time.` : 'Your guest is not told automatically: send them a message.'}</p>
          {hb && <TellGuest b={hb} timeZone={tz} text={movedText(hb, moved.start, host.profile.name, tz)} subject={`New time: ${hb.eventTitle}`} />}
          <Button variant="outline" asChild className="mt-5"><Link to="/app/bookings" className="text-ink no-underline">Back to Bookings</Link></Button>
        </div>
      ) : (
        <>
          <h1 className="text-2xl">Move {hb ? `${hb.guestName}’s` : 'this'} booking</h1>
          <p className="mt-1 text-[14px] text-muted-foreground">{b.eventTitle} · now {when(b.start)}</p>
          <GuestStoreContext.Provider value={value}>
            <Reschedule booking={b} tz={tz} id={id} token="" onDone={setMoved} />
          </GuestStoreContext.Provider>
        </>
      )}
    </div>
  )
}
