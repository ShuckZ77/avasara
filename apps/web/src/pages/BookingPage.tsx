import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Clock, Globe, Info } from 'lucide-react'
import { flushSync } from 'react-dom'
import { Link, useLocation, useParams } from 'react-router-dom'
import { addDays, toZoned, zonedToUtc } from '@core/tz.ts'
import { AvasaraError, hostCalls, usesOwnLink, wantsMeet, WHATSAPP_CALL, type EventType, type PublicHost } from '@core/model.ts'
import { joinName } from '@core/place.ts'
import { Button } from '@/components/ui/button'
import { Tip } from '@/components/ui/tip'
import { AddToCalendar } from '@/components/booking/AddToCalendar'
import { MeetingAbout } from '@/components/booking/MeetingAbout'
import { Address, PlaceIcon } from '@/components/booking/Place'
import { GuestFields } from '@/components/booking/GuestFields'
import { KeepLink } from '@/components/booking/KeepLink'
import { DayStrip } from '@/components/booking/DayStrip'
import { SlotPicker } from '@/components/booking/SlotPicker'
import { NoTimes } from '@/components/booking/NoTimes'
import { StillLoading } from '@/components/booking/StillLoading'
// The zone search dialog loads only when a guest clicks Change (keeps the booking page light).
const TimeZonePicker = lazy(() => import('@/components/booking/TimeZonePicker').then((m) => ({ default: m.TimeZonePicker })))
// The host's own confirmation after "Book next"; guests never load it.
const BookedFor = lazy(() => import('@/components/booking/BookedFor').then((m) => ({ default: m.BookedFor })))
// Only for meetings that ask for it (the host's switch).
const loadGuestGoogle = () => import('@/components/booking/GuestGoogle')
const GuestGoogle = lazy(() => loadGuestGoogle().then((m) => ({ default: m.GuestGoogle })))
import { LogoMark } from '@/components/brand/Logo'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import type { GooglePerson } from '@/components/booking/GuestGoogle'
import type { CalendarEvent } from '@/lib/ics'
import { detectTimeZone, noonOf, timeFormatter, weeksToShow, zoneCity, zoneLongName } from '@/lib/format'
import type { BookingReceipt } from '@/data/store'
import { useGuestStore } from '@/data/guest-store'
import { track } from '@/lib/analytics'
import { bookingLine } from '@/lib/change-limit'
import type { BookFor } from '@/lib/book-next'
import { dayPart } from '@/lib/format'
import { answersTo, detailProblems, firstWrong, phonePrefix, emailFix, stillWrong, type DetailErrors, type Details } from '@/lib/guest-details'
import { firstName } from '@/lib/first-name'
import { pageFailed } from '@/lib/page-failed'
import { LoadError } from '@/components/layout/LoadError'
import { messageOf } from '@/data/errors'
import { BOOKED_LINES, useFunLine } from '@/lib/fun'
import { tellParent } from '@/lib/embed'
import { forgetLinkState } from '@/lib/routing'
import { currentSource } from '@/lib/source'
import { botCheckKey, useBotCheck } from '@/lib/turnstile'

const WEEK = 7
const ADDRESS_LATER = 'You get the address after you book.'
const SIGN_IN_LATER = "You'll sign in with Google to book."
const TZ_KEY = 'avasara-guest-tz'

type Step = 'type' | 'time' | 'details' | 'booking' | 'done'

/** What the page shows about a host (from the store's public profile). */
interface HostView {
  handle: string
  name: string
  initials: string
  headline?: string
  timeZone: string
  place?: string
  eventTypes: EventType[]
  paused?: boolean
}
const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('')
const toView = (h: PublicHost): HostView => ({ ...h.profile, initials: initialsOf(h.profile.name), place: h.profile.place ?? h.profile.timeZone.split('/').pop()!.replace(/_/g, ' '), eventTypes: h.eventTypes, paused: h.paused })
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

function initialTimeZone(): string {
  try {
    return localStorage.getItem(TZ_KEY) || detectTimeZone()
  } catch {
    return detectTimeZone()
  }
}

export function BookingPage({ now: nowProp, handle: fixedHandle }: { now?: Date; handle?: string } = {}) {
  const params = useParams()
  const handle = fixedHandle ?? params.handle ?? ''
  const { store } = useGuestStore()
  // "Book next": the host books for someone. Said once, so their details don't stay in the browser's history.
  const { bookFor } = (useLocation().state ?? {}) as { bookFor?: BookFor }
  useEffect(() => { if (bookFor) forgetLinkState() }, [bookFor])
  const [state, setState] = useState<{ handle: string; host: HostView | null; error?: string } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const opened = useRef(false)
  useEffect(() => {
    let alive = true
    store.getPublicHost(handle).then((h) => {
      if (!alive) return
      setState({ handle, host: h ? toView(h) : null })
      if (!opened.current) {
        opened.current = true
        const src = currentSource()
        track('booking_page_opened', { host_known: !!h, ...(src ? { src } : {}) })
      }
    }, (err) => {
      // Offline or server trouble: say so and offer a retry, never a blank or endless skeleton.
      if (alive) setState({ handle, host: null, error: messageOf(err) })
    })
    return () => { alive = false }
  }, [handle, attempt, store])
  const hostName = state?.handle === handle ? state.host?.name : undefined
  useEffect(() => { if (hostName) document.title = `Book a time with ${hostName} | Avasara` }, [hostName])
  if (!state || state.handle !== handle) return <PageSkeleton />
  if (state.error) return <CantLoadPage message={state.error} onRetry={() => { setState(null); setAttempt((n) => n + 1) }} />
  if (!state.host) return <NoSuchPage handle={handle} />
  return <Booking host={state.host} now={nowProp} bookFor={bookFor} />
}

function Booking({ host, now: nowProp, bookFor }: { host: HostView; now?: Date; bookFor?: BookFor }) {
  const { store, embed } = useGuestStore()
  const newTab = embed ? '_blank' : undefined // nothing else may open inside someone's website
  const bookedLine = useFunLine(BOOKED_LINES) // demo only (see the confirmation)
  const [now] = useState(() => nowProp ?? new Date())
  const [tz, setTz] = useState(() => (bookFor ? host.timeZone : initialTimeZone()))
  const [tzOpen, setTzOpen] = useState(false)
  const [event, setEvent] = useState<EventType | null>(() => {
    if (host.eventTypes.length === 1) return host.eventTypes[0]
    const wanted = bookFor?.slug ?? /[?&]meeting=([a-z0-9-]+)/.exec(window.location.href)?.[1] // a link to one meeting
    return host.eventTypes.find((t) => t.slug === wanted) ?? null
  })
  const byPhone = !!event && hostCalls(event.meeting)
  const onWhatsApp = event?.meeting === WHATSAPP_CALL
  const [step, setStep] = useState<Step>(event ? 'time' : 'type')
  const [week, setWeek] = useState(0)
  const [dayIdx, setDayIdx] = useState<number | null>(null)
  const [dir, setDir] = useState<1 | -1>(1)
  const [pick, setPick] = useState<Date | null>(null)
  const [free, setFree] = useState<{ key: string; slots: Date[]; error?: string } | null>(null)
  const [refresh, setRefresh] = useState(0)
  const [notice, setNotice] = useState<string | null>(null)
  const [receipt, setReceipt] = useState<BookingReceipt | null>(null)
  const [details, setDetails] = useState<Details>(() => ({ name: bookFor?.name ?? '', email: bookFor?.email ?? '', phone: bookFor?.phone ?? phonePrefix(initialTimeZone()), notes: '', answers: {} }))
  const forName = bookFor && firstName(details.name)
  const [errors, setErrors] = useState<DetailErrors>({})
  const [askedEmail, setAskedEmail] = useState<string>()
  /** The guest's Google sign-in, in memory only. Kept when the time or the meeting changes. */
  const [person, setPerson] = useState<GooglePerson | null>(null)
  const signIn = !!event?.guestGoogle && !bookFor // a host who books for someone is already signed in
  const who = signIn ? person : null
  const guest = who ? { ...details, name: who.name, email: who.email } : details
  const signedAs = useRef<HTMLParagraphElement>(null)
  useEffect(() => { if (signIn) void loadGuestGoogle().catch(() => {}) }, [signIn])
  const bot = useBotCheck(store.kind === 'local' || bookFor ? undefined : botCheckKey()) // never in the demo; a host's session is enough
  const [formNotice, setFormNotice] = useState<string | null>(null)
  /** The time whose booking answer was lost, so a "taken" on the retry can say it was probably theirs. */
  const lostTry = useRef<number | null>(null)
  const alive = useRef(true)
  const heading = useRef<HTMLHeadingElement>(null)
  const problem = useRef<HTMLParagraphElement>(null)

  // Set on every mount (React may mount, unmount and remount; a cleanup-only flag would stay false).
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])
  // Each step change moves focus to its heading, so screen readers and keyboards follow the flow.
  const firstStep = useRef(true)
  useEffect(() => {
    if (firstStep.current) { firstStep.current = false; return }
    // A refused booking: go to the message (near the button), not back to the top of the form.
    if (step !== 'booking') (problem.current ?? heading.current)?.focus()
  }, [step])

  const fmtTime = useMemo(() => timeFormatter(tz), [tz])
  const fmtHost = useMemo(() => timeFormatter(host.timeZone), [host.timeZone])
  const fmtDow = useMemo(() => new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: tz }), [tz])
  const fmtLong = useMemo(() => new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz }), [tz])
  const fmtMonth = useMemo(() => new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: tz }), [tz])

  const today = toZoned(now, tz).date
  const weekStart = addDays(today, week * WEEK)
  // Free times for the visible week come from the store (the server's slots function, later).
  const slotsKey = event ? `${event.slug}|${tz}|${weekStart}|${refresh}` : ''
  const timesIn = useCallback((eventSlug: string, w: number) => store.getFreeSlots({
    handle: host.handle, eventSlug, from: zonedToUtc(addDays(today, w * WEEK), '00:00', tz), to: zonedToUtc(addDays(today, (w + 1) * WEEK), '00:00', tz),
  }), [store, host.handle, today, tz])
  useEffect(() => {
    if (!event) return
    let current = true
    timesIn(event.slug, week).then(
      (slots) => { if (current) setFree({ key: slotsKey, slots }) },
      (err) => { if (current) setFree({ key: slotsKey, slots: [], error: messageOf(err) }) },
    )
    return () => { current = false }
  }, [slotsKey, event, week, timesIn])
  const loadingSlots = !free || free.key !== slotsKey
  const slotsError = loadingSlots ? undefined : free.error
  // "Find the next free time" moved to another week: its button is gone, so go on from the heading.
  const jumped = useRef(false)
  useEffect(() => { if (jumped.current && !loadingSlots) { jumped.current = false; heading.current?.focus() } }, [loadingSlots])

  const days = useMemo(() => {
    if (!event || loadingSlots) return []
    return Array.from({ length: WEEK }, (_, i) => {
      const date = addDays(weekStart, i)
      const noon = noonOf(date, tz)
      const slots = free!.slots.filter((s) => toZoned(s, tz).date === date)
      return { date, slots, label: fmtDow.format(noon), isToday: date === today, dayNum: Number(date.slice(8, 10)), long: fmtLong.format(noon), count: slots.length }
    })
  }, [event, loadingSlots, free, weekStart, tz, today, fmtDow, fmtLong])

  const firstOpen = days.findIndex((d) => d.count > 0)
  const active = dayIdx !== null && days[dayIdx]?.count ? dayIdx : Math.max(firstOpen, 0)
  const day = days[active]
  const differentZone = toZoned(now, tz).time !== toZoned(now, host.timeZone).time

  const daysAhead = (d: Date) => Math.max(0, Math.round((d.getTime() - now.getTime()) / 86_400_000))
  function pickTime(s: Date) {
    setPick(s)
    track('time_picked', { part: dayPart(s, tz), days_ahead: daysAhead(s) })
  }

  function changeWeek(delta: number) {
    setWeek((w) => w + delta)
    setDayIdx(null)
    setDir(delta > 0 ? 1 : -1)
    setPick(null)
  }

  function selectDay(i: number) {
    if (i === active) return
    setDir(i > active ? 1 : -1)
    setDayIdx(i)
    setPick(null)
  }

  function chooseZone(z: string) {
    setTz(z)
    setPick(null)
    setDayIdx(null)
    try { localStorage.setItem(TZ_KEY, z) } catch { /* private mode */ }
    track('timezone_changed')
  }

  async function confirm(e: React.FormEvent) {
    e.preventDefault()
    if (signIn && !who) return
    const errs = detailProblems(guest, { byPhone, hostName: bookFor ? 'you' : host.name.split(' ')[0], tz, questions: event?.questions })
    setErrors(errs)
    if (Object.keys(errs).length) {
      track('details_invalid', { fields: Object.keys(errs).map((f) => (f === 'answers' ? 'question' : f)) })
      document.getElementById(firstWrong(errs))?.focus()
      return
    }
    // Asked once per address, never forced: a wrong one means the guest gets no invite.
    if (!who && askedEmail !== guest.email && emailFix(guest.email)) {
      setAskedEmail(guest.email)
      document.getElementById('f-email')?.focus()
      return
    }
    setStep('booking')
    setNotice(null)
    setFormNotice(null)
    const human = await bot.pass()
    if (!alive.current) return
    if (human.needsClick) {
      setFormNotice("Tick the box below to show you're human, then confirm.")
      setStep('details')
      return
    }
    try {
      // The store re-checks the time "server side". A short minimum keeps the progress line readable.
      const [r] = await Promise.all([
        store.createBooking({
          handle: host.handle, eventSlug: event!.slug, start: pick!,
          guest: {
            name: guest.name,
            email: guest.email,
            phone: details.phone.replace(/\D/g, '').length > 3 ? details.phone : undefined,
            notes: details.notes,
            ...(event!.questions?.length ? { answers: answersTo(event!.questions, details.answers) } : {}),
            ...(who ? { credential: who.credential } : {}),
          },
          botToken: human.token, source: bookFor ? 'host' : currentSource(), ...(bookFor ? { asHost: true } : {}),
        }),
        wait(500),
      ])
      if (!alive.current) return
      setReceipt(r)
      setStep('done')
      if (embed) tellParent({ avasara: 'booked', meeting: event!.slug, start: r.start.toISOString(), end: r.end.toISOString() })
      setRefresh((n) => n + 1)
      track('booking_completed', { duration_min: event!.durationMin, days_ahead: daysAhead(pick!), tz_differs: differentZone })
    } catch (err) {
      if (!alive.current) return
      const code = err instanceof AvasaraError ? err.code : ''
      // Too many tries (AVA-3004), the bot check failed (AVA-3008) or the host's session ended (AVA-1001): the time is fine, so stay here.
      if (code === 'AVA-3004' || code === 'AVA-3008' || code === 'AVA-1001') {
        bot.renew()
        setFormNotice((err as AvasaraError).message)
        setStep('details')
        return
      }
      // The answer was lost (no connection, or server trouble): the booking may or may not exist.
      // Stay on the form with the time kept; sending again is safe, because a time can't be booked twice.
      if (code === 'AVA-9003' || code === 'AVA-9001' || !code) {
        lostTry.current = pick!.getTime()
        pageFailed(embed ? '/embed/' : '/u/', code === 'AVA-9003' ? code : 'AVA-9001')
        bot.renew()
        setFormNotice("We couldn't hear back, so we don't know if this went through. Check your connection and tap Confirm again. It can't book you twice.")
        setStep('details')
        return
      }
      // The host changed the questions meanwhile, or now asks for a Google sign-in: show the meeting as it is now, with every
      // answer that still fits. A sign-in that was sent and refused is too old (Google's lasts an hour).
      if (code === 'AVA-3012' || code === 'AVA-3013') {
        bot.renew()
        const first = host.name.split(' ')[0]
        let message = code === 'AVA-3012' ? `${first} just changed the questions. Please check them and confirm again.`
          : who ? 'Your Google sign-in timed out. Sign in again; your answers are kept.' : `${first} now asks guests to sign in with Google. Your answers are kept.`
        if (code === 'AVA-3013') setPerson(null)
        try {
          const now = (await store.getPublicHost(host.handle))?.eventTypes.find((t) => t.slug === event!.slug)
          if (alive.current && now) setEvent(now)
        } catch (e) { message = messageOf(e) }
        if (!alive.current) return
        setFormNotice(message)
        setStep('details')
        return
      }
      // Taken meanwhile (AVA-3001) or no longer allowed (AVA-3005): back to times, keep what they typed.
      // Taken right after a lost answer for this same time: most likely their own booking went through.
      const mine = code === 'AVA-3001' && lostTry.current === pick!.getTime()
      lostTry.current = null
      setNotice(mine ? `That time is now booked, most likely by you a moment ago. ${bookFor ? 'Look in Bookings' : `Check your email for the invite, or contact ${host.name.split(' ')[0]},`} before booking again.` : (err as AvasaraError).message)
      setPick(null)
      setRefresh((n) => n + 1)
      setStep('time')
    }
  }

  function again() {
    setReceipt(null)
    setPick(null)
    setDayIdx(null)
    setStep('time')
  }

  const calEvent: CalendarEvent | null = pick && event
    ? {
        uid: `${host.handle}-${pick.getTime()}`,
        start: pick,
        end: receipt?.end ?? new Date(pick.getTime() + event.durationMin * 60_000),
        title: `${event.title} with ${host.name}`,
        location: receipt?.address,
        description: [receipt?.joinUrl ? `Join: ${receipt.joinUrl}` : '', event.description, store.kind === 'local' ? 'Booked with Avasara (demo).' : 'Booked with Avasara.'].filter(Boolean).join('\n'),
      }
    : null

  const pickLabel = pick && day ? `${fmtLong.format(pick)}, ${fmtTime.format(pick)}` : ''
  const limitLine = pick && event && !bookFor ? bookingLine(event.changeNoticeMin, pick, nowProp, tz) : null

  return (
    <div className="flex min-h-svh flex-col">
      {!embed && <div className="border-b border-line bg-action-tint/60">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-[clamp(16px,4vw,32px)] py-2">
          {store.kind === 'local' && (
            // The demo is reached from the home page, so it offers a clear way back. Real booking pages don't:
            // they belong to the host, and guests shouldn't be pulled away mid-booking.
            <Link to="/" className="-ml-2 inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[14px] font-medium text-ink no-underline hover:text-accent-ink">
              <ArrowLeft className="size-4" aria-hidden="true" />Home
            </Link>
          )}
          <p className="flex flex-1 items-center gap-2 text-[13px]">
            {store.kind === 'local' && (
              <>
                <Info className="size-4 shrink-0 text-accent-ink" strokeWidth={1.5} aria-hidden="true" />
                <span><span className="font-medium">Demo</span> with sample data.<span className="max-sm:hidden"> Bookings stay in this browser; no emails are sent.</span></span>
              </>
            )}
          </p>
          <ThemeToggle />
        </div>
      </div>}

      <main className="mx-auto grid w-full max-w-5xl flex-1 content-start gap-4 px-[clamp(16px,4vw,32px)] py-4 md:grid-cols-[300px_1fr] md:gap-6 md:py-10">
        {/* Host and meeting summary. Phones: one compact block so the time picker starts near the top. */}
        <aside className="md:sticky md:top-6 md:self-start">
          <div className="flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-action-tint font-semibold md:size-14 md:text-lg">{host.initials}</span>
            <div className="min-w-0">
              {/* Wrap up to two lines (was one line with "…", which cut headlines short on phones). */}
              <p className="line-clamp-2 break-words font-heading text-lg md:text-xl">{host.name}</p>
              <p className="line-clamp-2 break-words text-[13.5px] text-muted-foreground">{host.headline}</p>
            </div>
          </div>
          {/* Phones: one line, hidden on the confirmation (it repeats there). */}
          {event && step !== 'done' && (
            <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] md:hidden">
              <span className="font-semibold">{event.title}</span>
              <span className="text-muted-foreground">· {event.durationMin} min · {event.meeting}</span>
              {host.eventTypes.length > 1 && (step === 'time' || step === 'details') && (
                <button type="button" onClick={() => { setEvent(null); setPick(null); setStep('type') }} aria-label="Change meeting" className="tap font-medium text-accent-ink hover:underline">Change</button>
              )}
            </p>
          )}
          {event?.hasAddress && step !== 'done' && <p className="mt-1 text-[13.5px] text-muted-foreground md:hidden">{ADDRESS_LATER}</p>}
          {signIn && step === 'time' && <p className="mt-1 text-[13.5px] text-muted-foreground md:hidden">{SIGN_IN_LATER}</p>}
          {event && step === 'time' && <MeetingAbout key={event.slug} text={event.description} className="mt-2 md:hidden" />}
          {/* Larger screens: the full summary card. */}
          {event && (
            <dl className="mt-5 hidden gap-2.5 rounded-2xl border border-line bg-surface p-4 text-[14px] md:grid">
              <dt className="sr-only">Meeting</dt>
              <dd className="font-semibold">{event.title}</dd>
              <dt className="sr-only">Length</dt>
              <dd className="flex items-center gap-2 text-muted-foreground"><Clock className="size-4" strokeWidth={1.5} aria-hidden="true" />{event.durationMin} minutes</dd>
              <dt className="sr-only">Where</dt>
              <dd className="flex items-center gap-2 text-muted-foreground"><PlaceIcon meeting={event.meeting} />{event.meeting}</dd>
              {event.hasAddress && step !== 'done' && <dd className="text-[13.5px] text-muted-foreground">{ADDRESS_LATER}</dd>}
              {signIn && step === 'time' && <dd className="text-[13.5px] text-muted-foreground">{SIGN_IN_LATER}</dd>}
              {event.description && <><dt className="sr-only">About</dt><dd><MeetingAbout key={event.slug} text={event.description} /></dd></>}
              {pick && step !== 'time' && (
                <>
                  <dt className="sr-only">When</dt>
                  <dd className="border-t border-line pt-2.5 font-medium">{pickLabel}</dd>
                </>
              )}
            </dl>
          )}
          {event && host.eventTypes.length > 1 && (step === 'time' || step === 'details') && (
            <button type="button" onClick={() => { setEvent(null); setPick(null); setStep('type') }} className="mt-3 hidden items-center gap-1 text-[13.5px] text-accent-ink hover:underline md:inline-flex">
              <ArrowLeft className="size-4" aria-hidden="true" /> Choose a different meeting
            </button>
          )}
        </aside>

        {/* Steps */}
        <section className="relative self-start rounded-2xl border border-line bg-surface p-4 sm:p-6" aria-live="polite">
          {bookFor && (step === 'type' || step === 'time') && <ForWhom name={bookFor.name} />}
          {host.paused ? (
            // The host's Google connection has been broken for 48 hours, so times can't be checked (server: isPaused).
            <div role="status" className="py-6 text-center">
              <h2 className="text-2xl">Booking is paused for now</h2>
              <p className="mx-auto mt-2 max-w-sm text-[15px] text-muted-foreground">
                {host.name.split(' ')[0]}'s calendar needs reconnecting, so free times can't be checked. Please try again later, or contact {host.name.split(' ')[0]} directly.
              </p>
            </div>
          ) : <>
          {step === 'type' && (
            <div className="enter">
              <h1 ref={heading} tabIndex={-1} className="text-2xl outline-none">What would you like to book?</h1>
              <ul className="mt-5 grid gap-3">
                {host.eventTypes.map((t) => (
                  <li key={t.slug}>
                    <button
                      type="button"
                      onClick={() => { setEvent(t); setStep('time'); setDayIdx(null); setPick(null); track('event_type_selected', { duration_min: t.durationMin }) }}
                      className="lift group flex w-full items-center gap-4 rounded-2xl border border-line-strong p-4 text-left"
                    >
                      <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-action-tint font-semibold text-accent-ink tabular">{t.durationMin}′</span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{t.title}</span>
                        <span className="block text-[14px] text-muted-foreground">{t.durationMin} min · {t.meeting}</span>
                        <span className="mt-1 block text-[14px] text-muted-foreground">{t.description}</span>
                      </span>
                      <ArrowRight className="size-5 text-accent-ink transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {step === 'time' && event && slotsError && <LoadError className="mt-4" message={slotsError} onRetry={() => setRefresh((n) => n + 1)} />}

          {step === 'time' && event && !slotsError && !day && <SlotsSkeleton />}

          {step === 'time' && event && !slotsError && day && (
            <div className="enter">
              <div className="flex items-center justify-between gap-3">
                <h1 ref={heading} tabIndex={-1} className="text-2xl outline-none">Pick a time</h1>
                <div className="flex items-center gap-1">
                  <span className="mr-1 hidden text-[13.5px] text-muted-foreground sm:inline">{fmtMonth.format(noonOf(weekStart, tz))}</span>
                  <Tip text="Previous week"><Button variant="outline" size="icon" aria-label="Previous week" disabled={week === 0} onClick={() => changeWeek(-1)}><ChevronLeft className="size-4" /></Button></Tip>
                  <Tip text="Next week"><Button variant="outline" size="icon" aria-label="Next week" disabled={week >= weeksToShow(event.windowDays) - 1} onClick={() => changeWeek(1)}><ChevronRight className="size-4" /></Button></Tip>
                </div>
              </div>

              {notice && (
                <p role="alert" className="mt-4 rounded-xl border border-danger/40 bg-danger-tint px-3 py-2.5 text-[14px] text-danger">
                  {notice} Your details are kept.
                </p>
              )}

              <DayStrip className="mt-4" days={days} active={active} onSelect={selectDay} />

              <p className="mt-4 mb-2 text-[13px] text-muted-foreground">{day.long}</p>
              {firstOpen === -1
                ? <NoTimes key={slotsKey} week={week} windowDays={event.windowDays} today={today} host={host.name} look={async (w) => (await timesIn(event.slug, w)).length} onFound={(w) => { changeWeek(w - week); jumped.current = true }} />
                : <SlotPicker key={`${day.date}-${tz}`} slots={day.slots} timeZone={tz} picked={pick} onPick={pickTime} dir={dir} />}

              <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
                <Globe className="size-4" strokeWidth={1.5} aria-hidden="true" />
                Times in <span className="text-ink">{zoneLongName(tz, now)}</span>
                <button type="button" onClick={() => setTzOpen(true)} aria-label="Change time zone" className="tap font-medium text-accent-ink hover:underline">Change</button>
              </div>
              {differentZone && (
                <p className="mt-1 text-[13px] text-muted-foreground">
                  {host.name.split(' ')[0]} is in {host.place}{pick && <>: that's {fmtHost.format(pick)} for them</>}.
                </p>
              )}

              {/* Sticky on phones so the next step is always in reach. */}
              <div className="sticky bottom-3 mt-5">
                <Button variant="action" size="lg" className="group w-full" disabled={!pick} onClick={() => { setFormNotice(null); setStep('details'); track('details_started') }}>
                  {pick ? <>Continue · {fmtDow.format(pick)} {fmtTime.format(pick)} <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" /></> : 'Pick a time to continue'}
                </Button>
              </div>
              {tzOpen && (
                <Suspense fallback={null}>
                  <TimeZonePicker open={tzOpen} onOpenChange={setTzOpen} value={tz} onChange={chooseZone} />
                </Suspense>
              )}
            </div>
          )}

          {(step === 'details' || step === 'booking') && pick && event && (
            <form className="enter" onSubmit={confirm} noValidate>
              <button type="button" onClick={() => setStep('time')} className="tap mb-3 inline-flex items-center gap-1 text-[13.5px] text-accent-ink hover:underline" disabled={step === 'booking'}>
                <ArrowLeft className="size-4" aria-hidden="true" /> Change time
              </button>
              <h1 ref={heading} tabIndex={-1} className="text-2xl outline-none">{bookFor ? `${forName || 'Guest'}'s details` : 'Your details'}</h1>
              <p className="mt-1 text-[14px] text-muted-foreground">{pickLabel} · {event.durationMin} min</p>
              {limitLine && <p className="mt-1 text-[14px] text-muted-foreground">{limitLine}</p>}
              {signIn && !who ? null : <GuestFields details={details} onChange={(d) => { setErrors((e) => stillWrong(e, details, d)); setDetails(d) }} errors={errors} askedEmail={askedEmail} event={event} hostName={host.name.split(' ')[0]} demo={store.kind === 'local'} forGuest={bookFor && (forName || 'them')}
                who={who && (
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl bg-action-tint px-3 py-2.5 text-[14px]">
                    <p ref={signedAs} tabIndex={-1} className="min-w-0 wrap-anywhere outline-none">Booking as <b className="font-semibold">{who.name}</b>, {who.email.split('@')[0]}<wbr />@{who.email.split('@')[1]}</p>
                    <button type="button" disabled={step === 'booking'} onClick={() => { setPerson(null); heading.current?.focus() }} className="tap font-medium text-accent-ink hover:underline">Use another account</button>
                  </div>
                )} />}
              {formNotice && <p ref={problem} tabIndex={-1} role="alert" className="mt-5 outline-none rounded-xl border border-danger/40 bg-danger-tint px-3 py-2.5 text-[14px] text-danger">{formNotice}</p>}
              {signIn && !who ? (
                <Suspense fallback={<div className="h-28" />}>
                  <GuestGoogle host={{ handle: host.handle, first: host.name.split(' ')[0] }} slug={event.slug} onPerson={(p) => { flushSync(() => { setPerson(p); setFormNotice(null) }); signedAs.current?.focus() }} />
                </Suspense>
              ) : <>
              {/* Cloudflare's bot check: takes no space unless it needs the guest to tick a box. */}
              <div ref={bot.box} className={bot.visible ? 'mt-5' : undefined} />
              <Button type="submit" variant="action" size="lg" className="relative mt-6 w-full overflow-hidden" disabled={step === 'booking'} aria-busy={step === 'booking'}>
                {step === 'booking' ? 'Booking…' : 'Confirm booking'}
                {step === 'booking' && <span aria-hidden="true" className="book-progress absolute inset-x-0 bottom-0 h-[3px] bg-on-action/70" />}
              </Button>
              {!bookFor && <p className="mt-3 text-[13px] text-muted-foreground">
                Your details are shared with {host.name.split(' ')[0]} for this meeting. See our <Link to="/privacy" target={newTab}>Privacy Policy</Link>.
              </p>}
              </>}
            </form>
          )}

          {step === 'done' && event && receipt && bookFor && (
            <Suspense fallback={null}><BookedFor guest={details} event={event} receipt={receipt} when={pickLabel} timeZone={host.timeZone} /></Suspense>
          )}

          {step === 'done' && pick && event && calEvent && !bookFor && (
            <div className="enter py-4 text-center">
              <div className="relative mx-auto mb-4 grid size-18 place-items-center rounded-full bg-success-tint">
                <span aria-hidden="true" className="done-ring absolute inset-0 rounded-full border-2 border-gold" />
                <svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M5 12.5l4.5 4.5L19 7.5" className="animate-draw fill-none stroke-success [stroke-dasharray:30] [stroke-dashoffset:30]" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <h1 ref={heading} tabIndex={-1} className="text-3xl outline-none">You're booked</h1>
              {store.kind === 'local' && <p className="mt-1 text-[14px] text-accent-ink">{bookedLine}</p>}
              <p className="mt-2 text-lg">{pickLabel}</p>
              <p className="text-[14px] text-muted-foreground">
                {event.title} with {host.name}, {event.durationMin} min · {event.meeting}
                {differentZone && <><br />That's {fmtHost.format(pick)} {zoneCity(host.timeZone)} time for {host.name.split(' ')[0]}.</>}
              </p>
              {receipt?.address && <Address text={receipt.address} className="mx-auto mt-3 max-w-sm text-[14.5px]" />}
              <p className="mx-auto mt-4 max-w-sm text-[13.5px] wrap-anywhere text-muted-foreground">
                {store.kind === 'local'
                  ? <>In the real app, a calendar invite{wantsMeet(event.meeting) ? ' with a Meet link' : ''} goes to {guest.email.trim()}. This demo doesn't send emails.</>
                  : receipt?.joinUrl
                    ? <>{receipt.invited ? `A Google Calendar invite is on its way to ${guest.email.trim()}. ` : 'Save this link for the meeting: '}<a href={receipt.joinUrl} target="_blank" rel="noopener noreferrer" className="font-medium">Join on {joinName(receipt.joinUrl)}</a></>
                  : receipt?.meetUrl
                    ? <>A Google Calendar invite with the Meet link is on its way to {guest.email.trim()}. <a href={receipt.meetUrl} target="_blank" rel="noopener noreferrer" className="font-medium">Join with Google Meet</a></>
                    : receipt?.invited
                      ? <>A Google Calendar invite is on its way to {guest.email.trim()}.{byPhone ? ` ${host.name.split(' ')[0]} will call you on ${onWhatsApp ? 'WhatsApp, ' : ''}${details.phone.trim()}.` : ''}</>
                    : receipt?.inviteLater
                      ? <>Your calendar invite may take a minute. If it doesn't come, contact {host.name.split(' ')[0]}. Keep your private link below.{byPhone ? ` ${host.name.split(' ')[0]} will call you on ${onWhatsApp ? 'WhatsApp, ' : ''}${details.phone.trim()}.` : ''}</>
                      : <>{(wantsMeet(event.meeting) || usesOwnLink(event.meeting)) && `${host.name.split(' ')[0]} will send you the meeting link. `}Add the meeting to your calendar below. Email confirmations aren't sent yet, so keep your private link.</>}
              </p>
              <AddToCalendar event={calEvent} className="mt-6 justify-center" />
              {receipt && <KeepLink receipt={receipt} tz={tz} />}
              <button type="button" onClick={again} className="tap mt-5 text-[14px] font-medium text-accent-ink hover:underline">Book another time</button>
            </div>
          )}
          </>}
        </section>
      </main>

      <p className="pb-8 text-center text-[13px] text-muted-foreground">
        <Link to="/?src=booking_page" target={newTab} className="tap inline-flex items-center gap-2 text-muted-foreground no-underline hover:text-accent-ink">
          <LogoMark className="size-5 rounded-md text-[12px]" /> Booked with Avasara · Get your own link
        </Link>
      </p>
    </div>
  )
}

/** "Book next": who the host is booking for, and the way back (an app on the Home Screen has no back button). */
function ForWhom({ name }: { name: string }) {
  return <p className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl bg-action-tint px-3 py-2.5 text-[14px]"><span className="min-w-0 wrap-anywhere">Booking for <b className="font-semibold">{name}</b></span><Link to="/app/bookings" className="tap font-medium">Back to Bookings</Link></p>
}

function CantLoadPage({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center px-5 text-center">
      <LogoMark className="size-12 rounded-xl text-2xl" />
      <h1 className="mt-5 text-3xl">Can't open this page</h1>
      <p role="alert" className="mt-2 max-w-sm text-muted-foreground">{message}</p>
      <Button variant="action" className="mt-6" onClick={onRetry}>Try again</Button>
    </div>
  )
}

function NoSuchPage({ handle }: { handle: string }) {
  const newTab = useGuestStore().embed ? '_blank' : undefined
  return (
    <div className="flex min-h-svh flex-col items-center justify-center px-5 text-center">
      <LogoMark className="size-12 rounded-xl text-2xl" />
      <h1 className="mt-5 text-3xl">No booking page here yet</h1>
      <p className="mt-2 max-w-sm text-muted-foreground">
        Nobody uses the link <span className="font-medium text-ink">/u/{handle}</span> yet. Check the link with the person who sent it.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button variant="outline" asChild><Link to="/demo" target={newTab} className="text-ink no-underline">See a demo page</Link></Button>
        <Button variant="action" asChild><Link to="/login" target={newTab} className="text-on-action no-underline">Get your own link</Link></Button>
      </div>
    </div>
  )
}

/** Placeholder blocks with a soft pulse while times load (design.md: no spinners on guest pages). */
function SlotsSkeleton() {
  return (
    <>
    <div aria-busy="true" aria-label="Loading times" className="animate-pulse">
      <div className="h-8 w-40 rounded-lg bg-muted" />
      <div className="mt-4 grid grid-cols-7 gap-1.5">{Array.from({ length: 7 }, (_, i) => <div key={i} className="h-[58px] rounded-[10px] bg-muted sm:h-[78px]" />)}</div>
      <div className="mt-6 grid grid-cols-3 gap-1.5">{Array.from({ length: 3 }, (_, i) => <div key={i} className="h-8 rounded-full bg-muted" />)}</div>
      <div className="mt-4 grid grid-cols-3 gap-2">{Array.from({ length: 6 }, (_, i) => <div key={i} className="h-11 rounded-[10px] bg-muted" />)}</div>
    </div>
    <StillLoading className="mt-4" />
    </>
  )
}

function PageSkeleton() {
  return (
    <>
    <div aria-busy="true" aria-label="Loading booking page" className="mx-auto max-w-5xl animate-pulse px-[clamp(16px,4vw,32px)] py-10">
      <div className="flex items-center gap-3">
        <div className="size-12 rounded-full bg-muted" />
        <div className="grid gap-2"><div className="h-5 w-40 rounded bg-muted" /><div className="h-4 w-28 rounded bg-muted" /></div>
      </div>
      <div className="mt-8 h-64 rounded-2xl bg-muted" />
    </div>
    <StillLoading className="px-5" />
    </>
  )
}
