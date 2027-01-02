import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, CalendarClock, ChevronLeft, ChevronRight, Info, X } from 'lucide-react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { AvasaraError } from '@core/model.ts'
import { addDays, toZoned, zonedToUtc } from '@core/tz.ts'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/hooks/useConfirm'
import { Tip } from '@/components/ui/tip'
import { AddToCalendar } from '@/components/booking/AddToCalendar'
import { MeetingAbout } from '@/components/booking/MeetingAbout'
import { Address, PlaceIcon } from '@/components/booking/Place'
import { DayStrip } from '@/components/booking/DayStrip'
import { SlotPicker } from '@/components/booking/SlotPicker'
import { NoTimes } from '@/components/booking/NoTimes'
import { YourAnswers } from '@/components/booking/YourAnswers'
import { StillLoading } from '@/components/booking/StillLoading'
import { LogoMark } from '@/components/brand/Logo'
import type { GuestBooking } from '@/data/store'
import { track } from '@/lib/analytics'
import { leftLine, moveLine, shortWhen } from '@/lib/change-limit'
import { detectTimeZone, noonOf, timeFormatter, weeksToShow, zoneLongName } from '@/lib/format'
import { LoadError } from '@/components/layout/LoadError'
import { messageOf } from '@/data/errors'
import { guestPaths, useGuestStore } from '@/data/guest-store'

const WEEK = 7
/** No answer, or a broken one: nothing is known about the booking itself. */
const noAnswer = (e: unknown) => !(e instanceof AvasaraError) || e.code === 'AVA-9003' || e.code === 'AVA-9001'
const guestZone = () => {
  try { return localStorage.getItem('avasara-guest-tz') || detectTimeZone() } catch { return detectTimeZone() }
}

/** Guest's private page from the confirmation link: see, reschedule or cancel. No account needed. */
export function ManageBooking() {
  const { store, base, signedIn } = useGuestStore()
  const params = useParams()
  const { hash } = useLocation()
  const id = params.id ?? ''
  // Hash links carry the token in the route; clean links carry it after the '#'.
  const token = params.token ?? decodeURIComponent(hash.slice(1))
  const [state, setState] = useState<{ booking: GuestBooking; /** When it came, by this phone's clock. */ at: number } | { error: string; noAnswer: boolean } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [mode, setMode] = useState<'view' | 'reschedule'>('view')
  const [notice, setNotice] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [ask, question] = useConfirm()
  const [tz] = useState(guestZone)
  const [now, setNow] = useState(() => Date.now())
  const [sending, setSending] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    let alive = true
    store.getGuestBooking(id, token)
      .then((booking) => { if (alive) setState({ booking, at: Date.now() }) })
      .catch((e) => { if (alive) setState({ error: messageOf(e), noAnswer: noAnswer(e) }) })
    return () => { alive = false }
  }, [id, token, store, attempt])

  useEffect(() => { heading.current?.focus() }, [mode])
  // "40 more minutes" stays true while the page is open.
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t) }, [])

  const fmt = useMemo(() => new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz }), [tz])
  const time = useMemo(() => timeFormatter(tz), [tz])

  if (!state) {
    return (
      <>
        <div className="mx-auto max-w-lg animate-pulse p-10" aria-busy="true"><div className="h-64 rounded-2xl bg-muted" /></div>
        <StillLoading className="px-5" />
      </>
    )
  }

  if ('error' in state && state.noAnswer) {
    return (
      <Shell>
        <h1 ref={heading} tabIndex={-1} className="text-2xl outline-none">Can’t open your booking</h1>
        <LoadError className="mt-4" message={state.error} onRetry={() => { setState(null); setAttempt((n) => n + 1) }} />
      </Shell>
    )
  }

  if ('error' in state) {
    return (
      <Shell>
        <h1 ref={heading} tabIndex={-1} className="text-2xl outline-none">{signedIn ? 'Can’t open this booking' : 'Link not valid'}</h1>
        <p className="mt-2 text-muted-foreground">{state.error}</p>
      </Shell>
    )
  }

  const b = state.booking
  const hostTime = timeFormatter(b.hostTimeZone)
  const differentZone = toZoned(b.start, tz).time !== toZoned(b.start, b.hostTimeZone).time
  const cancelled = b.status === 'cancelled'
  // `changeUntil` comes only for a meeting that hasn't started. If this phone already thought so then, its clock is wrong.
  const started = b.start.getTime() <= now && !(b.changeUntil && b.start.getTime() <= state.at)
  const first = b.hostName.split(' ')[0]

  /** The limit passed while this page was open (AVA-3011): show the booking as the server sees it now. */
  async function tooLate() {
    const fresh = await store.getGuestBooking(id, token).catch((): GuestBooking => ({ ...b, late: true }))
    setState({ booking: fresh, at: Date.now() })
    setNotice(null)
    setProblem('That was too late, so nothing has changed.')
    setMode('view')
  }

  async function cancel() {
    const words = b.late ? { title: `Tell ${first} you can’t come?`, yes: 'I can’t come' } : { title: 'Cancel your booking?', yes: 'Cancel booking' }
    if (!await ask({ ...words, body: `${b.eventTitle} with ${b.hostName}, ${fmt.format(b.start)}, ${time.format(b.start)}. ${b.late ? 'This cancels your booking, and someone' : 'Someone'} else can then take this time.`, no: 'Keep booking', danger: true })) return
    setNotice(null)
    setProblem(null)
    setSending(true) // one at a time: a second tap would tell the host twice
    try {
      await store.guestCancel(id, token, b.late)
      track('guest_cancelled')
      setState({ booking: { ...b, status: 'cancelled' }, at: Date.now() })
      setNotice(b.late ? `Your booking is cancelled. ${first} can see this in Avasara.` : 'Your booking is cancelled. The time is free for others again.')
    } catch (e) {
      if (e instanceof AvasaraError && e.code === 'AVA-3011') return await tooLate()
      setProblem(noAnswer(e)
        ? "We couldn't hear back, so we don't know if your booking was cancelled. Check your connection and cancel it again. That's safe to repeat."
        : `${messageOf(e)} Your booking has not been cancelled.`)
    } finally {
      setSending(false)
    }
  }

  if (mode === 'reschedule') {
    return (
      <Shell>
        <button type="button" onClick={() => setMode('view')} className="tap mb-3 inline-flex items-center gap-1 text-[13.5px] text-accent-ink hover:underline">
          <ArrowLeft className="size-4" aria-hidden="true" /> Back
        </button>
        <h1 ref={heading} tabIndex={-1} className="text-2xl outline-none">Pick a new time</h1>
        <p className="mt-1 text-[14px] text-muted-foreground">Now: {fmt.format(b.start)}, {time.format(b.start)}</p>
        <Reschedule
          booking={b}
          tz={tz}
          onDone={(moved) => {
            track('guest_rescheduled', { days_moved: Math.round((moved.start.getTime() - b.start.getTime()) / 86_400_000) })
            setState({ booking: moved, at: Date.now() })
            setNotice('Your booking is moved. The host sees the new time.')
            setMode('view')
          }}
          id={id}
          token={token}
          onLate={tooLate}
        />
      </Shell>
    )
  }

  return (
    <Shell>
      <h1 ref={heading} tabIndex={-1} className="text-2xl outline-none">{cancelled ? 'Booking cancelled' : 'Your booking'}</h1>
      {question}
      {problem && <p role="alert" className="mt-3 rounded-xl border border-danger/40 bg-danger-tint px-3 py-2.5 text-[14px] text-danger">{problem}</p>}
      {notice && <p role="status" className="mt-3 rounded-xl border border-success/30 bg-success-tint px-3 py-2.5 text-[14px] text-success">{notice}</p>}
      <dl className="mt-5 grid gap-2 rounded-2xl border border-line bg-surface p-5 text-[14.5px]">
        <dt className="sr-only">With</dt>
        <dd className="font-semibold">{b.eventTitle} with {b.hostName}</dd>
        <dt className="sr-only">When</dt>
        <dd className={cancelled ? 'text-muted-foreground line-through' : ''}>
          {fmt.format(b.start)}, {time.format(b.start)} · {b.durationMin} min
          <span className="block text-[13px] text-muted-foreground">Times in {zoneLongName(tz, b.start)}{differentZone && <> · {hostTime.format(b.start)} for {b.hostName.split(' ')[0]}</>}</span>
        </dd>
        <dt className="sr-only">Where</dt>
        <dd className="flex items-center gap-2 text-muted-foreground"><PlaceIcon meeting={b.meeting} />{b.meeting}{!cancelled && (b.joinUrl ?? b.meetUrl) && <> · <a href={b.joinUrl ?? b.meetUrl} target="_blank" rel="noopener noreferrer" className="font-medium">Join</a></>}</dd>
        {b.address && !cancelled && <><dt className="sr-only">Address</dt><dd><Address text={b.address} className="pl-6" /></dd></>}
        {b.description && <><dt className="sr-only">About</dt><dd><MeetingAbout text={b.description} className="border-t border-line pt-2.5" /></dd></>}
      </dl>
      <YourAnswers answers={b.answers} host={b.hostName.split(' ')[0]} />

      {cancelled ? (
        <Button variant="action" className="mt-6" asChild>
          <Link to={guestPaths(base).host(b.hostHandle)} className="text-on-action no-underline">Book a new time with {b.hostName.split(' ')[0]}</Link>
        </Button>
      ) : started ? (
        <p className="mt-6 text-[14px] text-muted-foreground">This meeting has started, so it can no longer be moved or cancelled here. If something needs to change, contact {b.hostName.split(' ')[0]}.</p>
      ) : b.late && b.changeUntil ? (
        <div className="mt-6 grid justify-items-start gap-3 text-[14px]">
          <p>It’s too late to move this here. Changes closed on {shortWhen(b.changeUntil, tz)}. To ask for another time, contact {first} {signedIn ? 'directly' : 'the way you got this link'}.</p>
          <p className="text-muted-foreground">Can’t make it? Say so here, and the time is free for someone else.</p>
          <Button variant="outline" disabled={sending} onClick={cancel} className="text-danger"><X className="size-4" aria-hidden="true" />I can’t come</Button>
        </div>
      ) : (
        <div className="mt-6 flex flex-wrap gap-2">
          {b.changeUntil && <p className="w-full text-[14px] text-muted-foreground">{leftLine(b.changeUntil, now, tz)}</p>}
          <Button variant="action" disabled={sending} onClick={() => { setNotice(null); setMode('reschedule') }}><CalendarClock className="size-4" aria-hidden="true" />Reschedule</Button>
          <Button variant="outline" disabled={sending} onClick={cancel} className="text-danger"><X className="size-4" aria-hidden="true" />Cancel booking</Button>
        </div>
      )}
      {!cancelled && b.end.getTime() > now && (
        <div className="mt-6">
          <AddToCalendar event={{
            uid: b.id, start: b.start, end: b.end, title: `${b.eventTitle} with ${b.hostName}`, location: b.address,
            description: [b.joinUrl ?? b.meetUrl ? `Join: ${b.joinUrl ?? b.meetUrl}` : '', b.description, 'Booked with Avasara.'].filter(Boolean).join('\n'),
          }} />
          {(b.invited || !b.late) && <p className="mt-2 text-[13px] text-muted-foreground">{b.invited ? 'Google also emailed you an invite. Add it here only if you can’t find that one.' : 'If you move this booking later, add it again and delete the old one.'}</p>}
        </div>
      )}
      <p className="mt-6 flex items-start gap-2 text-[13px] text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {signedIn ? 'Only you can open this page, while you are signed in.' : "This page is private to you. Anyone with this link can change the booking, so don't share it."}
      </p>
    </Shell>
  )
}

export function Reschedule({ booking, tz, id, token, onDone, onLate }: { booking: GuestBooking; tz: string; id: string; token: string; onDone: (b: GuestBooking) => void; /** The host's time limit has passed. */ onLate?: () => void }) {
  const { store } = useGuestStore()
  const [now] = useState(() => new Date())
  const [week, setWeek] = useState(0)
  const [dayIdx, setDayIdx] = useState<number | null>(null)
  const [pick, setPick] = useState<Date | null>(null)
  const [free, setFree] = useState<{ key: string; slots: Date[]; error?: string } | null>(null)
  const [refresh, setRefresh] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [unsure, setUnsure] = useState<Date | null>(null) // we asked for this time and never heard back
  const today = toZoned(now, tz).date
  const start = addDays(today, week * WEEK)
  const key = `${start}|${tz}|${refresh}`
  const fmtDow = useMemo(() => new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: tz }), [tz])
  const fmtLong = useMemo(() => new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz }), [tz])

  const timesIn = useCallback((w: number) => store.getFreeSlots({
    handle: booking.hostHandle, eventSlug: booking.eventSlug, from: zonedToUtc(addDays(today, w * WEEK), '00:00', tz), to: zonedToUtc(addDays(today, (w + 1) * WEEK), '00:00', tz),
  }), [store, booking.hostHandle, booking.eventSlug, today, tz])
  useEffect(() => {
    let alive = true
    timesIn(week)
      .then(
        (slots) => { if (alive) setFree({ key, slots }) },
        (e) => { if (alive) setFree({ key, slots: [], error: messageOf(e) }) },
      )
    return () => { alive = false }
  }, [key, week, timesIn])

  const loading = !free || free.key !== key
  const loadError = loading ? undefined : free.error
  // "Find the next free time" moved to another week: its button is gone, so go on from the day it opened.
  const jumped = useRef(false)
  const dayLine = useRef<HTMLParagraphElement>(null)
  useEffect(() => { if (jumped.current && !loading) { jumped.current = false; dayLine.current?.focus() } }, [loading])
  const days = loading ? [] : Array.from({ length: WEEK }, (_, i) => {
    const date = addDays(start, i)
    const noon = noonOf(date, tz)
    const slots = free!.slots.filter((s) => toZoned(s, tz).date === date)
    return { date, slots, label: fmtDow.format(noon), isToday: date === today, dayNum: Number(date.slice(8, 10)), long: fmtLong.format(noon), count: slots.length }
  })
  const firstOpen = days.findIndex((d) => d.count > 0)
  const active = dayIdx !== null && days[dayIdx]?.count ? dayIdx : Math.max(firstOpen, 0)
  const day = days[active]

  async function confirm() {
    if (!pick) return
    setSaving(true)
    setError(null)
    try {
      onDone(await store.guestReschedule(id, token, pick))
    } catch (e) {
      if (noAnswer(e)) return checkMoved(pick)
      if (onLate && e instanceof AvasaraError && e.code === 'AVA-3011') return onLate()
      setSaving(false)
      setPick(null)
      setError(messageOf(e))
      setRefresh((n) => n + 1) // reload free times: the one picked is probably gone
    }
  }

  /** The move may have worked although its answer got lost: look before saying anything about the time. */
  async function checkMoved(to: Date) {
    setSaving(true)
    try {
      const saved = await store.getGuestBooking(id, token)
      if (saved.start.getTime() === to.getTime()) return onDone(saved)
      setUnsure(null)
      setPick(null)
      setError("We couldn't hear back, and the booking hasn't moved. Pick a time to try again.")
      setRefresh((n) => n + 1)
    } catch {
      setUnsure(to)
    }
    setSaving(false)
  }

  const limitLine = pick && moveLine(booking.changeNoticeMin, pick, undefined, tz)

  if (unsure) {
    return (
      <div className="mt-5 rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <p role="alert" className="text-[14.5px]">We couldn't hear back, so we don't know if the booking moved to {fmtLong.format(unsure)}, {timeFormatter(tz).format(unsure)}. Check your connection, then look again.</p>
        <Button variant="action" className="mt-4" disabled={saving} onClick={() => checkMoved(unsure)}>{saving ? 'Checking…' : 'Check again'}</Button>
      </div>
    )
  }

  return (
    <div className="mt-5 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div className="mb-3 flex justify-end gap-1">
        <Tip text="Previous week"><Button variant="outline" size="icon" aria-label="Previous week" disabled={week === 0} onClick={() => { setWeek(week - 1); setDayIdx(null); setPick(null) }}><ChevronLeft className="size-4" /></Button></Tip>
        <Tip text="Next week"><Button variant="outline" size="icon" aria-label="Next week" disabled={week >= weeksToShow(90) - 1} onClick={() => { setWeek(week + 1); setDayIdx(null); setPick(null) }}><ChevronRight className="size-4" /></Button></Tip>
      </div>
      {error && <p role="alert" className="mb-3 rounded-xl border border-danger/40 bg-danger-tint px-3 py-2 text-[14px] text-danger">{error}</p>}
      {loadError ? (
        <LoadError message={loadError} onRetry={() => setRefresh((n) => n + 1)} />
      ) : loading || !day ? (
        <>
          <div aria-busy="true" className="h-48 animate-pulse rounded-xl bg-muted" />
          <StillLoading className="mt-4" />
        </>
      ) : (
        <>
          <DayStrip days={days} active={active} onSelect={(i) => { setDayIdx(i); setPick(null) }} />
          <p ref={dayLine} tabIndex={-1} className="mt-4 mb-2 text-[13px] text-muted-foreground outline-none">{day.long}</p>
          {firstOpen === -1
            ? <NoTimes key={key} week={week} windowDays={90} today={today} host={token ? booking.hostName : undefined} look={async (w) => (await timesIn(w)).length} onFound={(w) => { jumped.current = true; setWeek(w); setDayIdx(null); setPick(null) }} />
            : <SlotPicker key={day.date} slots={day.slots} timeZone={tz} picked={pick} onPick={setPick} />}
          <Button variant="action" size="lg" className="mt-5 w-full" disabled={!pick || saving} onClick={confirm}>
            {saving ? 'Moving…' : pick ? `Move to ${fmtDow.format(pick)} ${timeFormatter(tz).format(pick)}` : 'Pick a new time'}
          </Button>
          {limitLine && <p className="mt-2 text-[13.5px] text-muted-foreground">{limitLine}</p>}
        </>
      )}
    </div>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  const { signedIn } = useGuestStore()
  return (
    <div className="flex min-h-svh flex-col">
      <main className="mx-auto w-full max-w-lg flex-1 px-[clamp(16px,4vw,32px)] py-10">
        {signedIn && <Link to="/attending" className="tap mb-4 inline-flex items-center gap-1 text-[13.5px]"><ArrowLeft className="size-4" aria-hidden="true" />I’m attending</Link>}
        {children}
      </main>
      <p className="pb-8 text-center text-[13px]">
        <Link to="/" className="tap inline-flex items-center gap-2 text-muted-foreground no-underline hover:text-accent-ink">
          <LogoMark className="size-5 rounded-md text-[12px]" /> Booked with Avasara
        </Link>
      </p>
    </div>
  )
}
