import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, CalendarClock } from 'lucide-react'
import { toZoned } from '@core/tz.ts'
import type { TimeRange } from '@core/types.ts'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { SlotPicker } from '@/components/booking/SlotPicker'
import { detectTimeZone, noonOf, timeFormatter, zoneLongName } from '@/lib/format'
import { PRIYA, availability } from '@/lib/sample-host'

/**
 * Interactive preview of the guest booking flow on the landing page.
 * Uses the real slot engine with sample host data. Times show in the visitor's own time zone.
 */
const HOST = PRIYA
const EVENT = PRIYA.eventTypes[0]
const DAYS_SHOWN = 5

interface Props {
  className?: string
  /** For tests: fixed clock and visitor time zone. */
  now?: Date
  timeZone?: string
}

type Phase = 'pick' | 'booking' | 'done'

export function DemoCard({ className, now: nowProp, timeZone: tzProp }: Props) {
  const [now] = useState(() => nowProp ?? new Date())
  const [tz] = useState(() => tzProp ?? detectTimeZone())
  const [booked, setBooked] = useState<TimeRange[]>([])
  const [dayIdx, setDayIdx] = useState<number | null>(null)
  const [dir, setDir] = useState<1 | -1>(1)
  const [pick, setPick] = useState<Date | null>(null)
  const [phase, setPhase] = useState<Phase>('pick')
  const dayRefs = useRef<(HTMLButtonElement | null)[]>([])
  const timer = useRef<number | undefined>(undefined)
  const doneHeading = useRef<HTMLHeadingElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const returnFocus = useRef(false)

  useEffect(() => () => window.clearTimeout(timer.current), [])
  // Move focus with the flow: into the confirmation, and back to the times after "Book another".
  useEffect(() => {
    if (phase === 'done') doneHeading.current?.focus()
    if (phase === 'pick' && returnFocus.current) {
      returnFocus.current = false
      body.current?.querySelector<HTMLButtonElement>('[aria-label$=" times"] button')?.focus()
    }
  }, [phase])

  const fmtTime = useMemo(() => timeFormatter(tz), [tz])
  const fmtHostTime = useMemo(() => timeFormatter(HOST.timeZone), [])
  const fmtDow = useMemo(() => new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: tz }), [tz])
  const fmtLong = useMemo(() => new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz }), [tz])

  // Visitor-local days starting today, each with its free slots from the real engine.
  const days = useMemo(
    () =>
      availability({ host: HOST, durationMin: EVENT.durationMin, guestTimeZone: tz, now, count: DAYS_SHOWN, bookings: booked }).map((d, i) => {
        const noon = noonOf(d.date, tz)
        return { ...d, dow: i === 0 ? 'Today' : fmtDow.format(noon), dayNum: Number(d.date.slice(8, 10)), long: fmtLong.format(noon) }
      }),
    [now, tz, booked, fmtDow, fmtLong],
  )

  const firstOpen = days.findIndex((d) => d.slots.length > 0)
  // A chosen day that is now fully booked falls back to the first open day (keeps keyboard access).
  const active = dayIdx !== null && days[dayIdx]?.slots.length ? dayIdx : Math.max(firstOpen, 0)
  const day = days[active]
  const nextAvailable = firstOpen >= 0 ? { idx: firstOpen, at: days[firstOpen].slots[0] } : null
  const zone = zoneLongName(tz, now)
  const sameZone = toZoned(now, tz).time === toZoned(now, HOST.timeZone).time

  function selectDay(i: number) {
    if (i === active) return
    setDir(i > active ? 1 : -1)
    setDayIdx(i)
    setPick(null)
  }

  function onDayKey(e: React.KeyboardEvent) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const step = e.key === 'ArrowRight' ? 1 : -1
    let i = active
    do i += step
    while (i >= 0 && i < DAYS_SHOWN && days[i].slots.length === 0)
    if (i >= 0 && i < DAYS_SHOWN) {
      selectDay(i)
      dayRefs.current[i]?.focus()
    }
  }

  function book() {
    if (!pick) return
    setPhase('booking')
    // Short pause so the "booking" state is visible; the real page waits for the server here.
    timer.current = window.setTimeout(() => setPhase('done'), 650)
  }

  function again() {
    if (pick) setBooked((b) => [...b, { start: pick, end: new Date(pick.getTime() + 30 * 60_000) }])
    setPick(null)
    returnFocus.current = true
    setPhase('pick')
  }

  return (
    <section
      aria-label="Try the booking page"
      className={cn(
        'demo-card relative isolate overflow-hidden rounded-2xl border border-line bg-surface p-4 sm:p-6',
        'transition-[border-color] duration-200 hover:border-gold',
        className,
      )}
    >
      {/* Everything under the confirmation is inert while it shows. */}
      <div ref={body} inert={phase === 'done'}>
      {/* Host */}
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-action-tint font-semibold">{HOST.initials}</span>
        <div className="min-w-0">
          <p className="truncate font-semibold">{HOST.name}</p>
          <p className="truncate text-[13.5px] text-muted-foreground">{EVENT.durationMin}-min {EVENT.title.toLowerCase()} · {EVENT.meeting}</p>
        </div>
      </div>

      {/* Next available shortcut */}
      {nextAvailable && (
        <button
          type="button"
          onClick={() => { selectDay(nextAvailable.idx); setPick(nextAvailable.at) }}
          className="group mt-4 inline-flex items-center gap-1.5 rounded-full border border-line-strong px-3 py-1.5 text-[13px] transition-colors duration-150 hover:border-gold"
        >
          <CalendarClock className="size-3.5 text-gold-ink" strokeWidth={1.5} aria-hidden="true" />
          Next available: <span className="font-semibold">{days[nextAvailable.idx].dow} {fmtTime.format(nextAvailable.at)}</span>
        </button>
      )}

      {/* Days: equal columns that always fit; a highlight glides to the selected day. */}
      <div role="group" aria-label="Pick a day" onKeyDown={onDayKey} className="relative mt-4 grid grid-cols-5 gap-[var(--gap)] [--gap:0.375rem] sm:[--gap:0.5rem]" style={{ '--i': active } as React.CSSProperties}>
        <span aria-hidden="true" className="day-glider pointer-events-none absolute inset-y-0 left-0 rounded-[10px] border-2 border-accent-ink bg-action-tint" />
        {days.map((d, i) => {
          const off = d.slots.length === 0
          const on = i === active
          return (
            <button
              key={d.date}
              ref={(el) => { dayRefs.current[i] = el }}
              type="button"
              aria-pressed={on}
              aria-label={`${d.long}, ${off ? 'no times' : `${d.slots.length} times`}`}
              tabIndex={on ? 0 : -1}
              disabled={off}
              onClick={() => selectDay(i)}
              className={cn(
                'relative z-10 rounded-[10px] border py-2 text-center transition-[border-color,opacity,transform] duration-150 active:scale-[0.97]',
                on ? 'border-transparent' : 'border-line-strong hover:border-gold',
                off && 'cursor-not-allowed opacity-40',
              )}
            >
              <span className="block truncate text-[11px] text-muted-foreground sm:text-[11.5px]">{d.dow}</span>
              <span className="tabular block text-[17px] leading-tight font-semibold">{d.dayNum}</span>
              <span className="mt-0.5 block text-[10.5px] text-muted-foreground">{off ? 'Off' : `${d.slots.length} free`}</span>
            </button>
          )
        })}
      </div>

      {/* Times */}
      <p className="mt-4 mb-2 text-[13px] text-muted-foreground">{day.long}</p>
      <SlotPicker key={day.date} slots={day.slots} timeZone={tz} picked={pick} onPick={setPick} dir={dir} />

      {/* Book */}
      <Button
        variant="action"
        size="lg"
        className="group relative mt-4 w-full overflow-hidden"
        disabled={!pick || phase !== 'pick'}
        aria-busy={phase === 'booking'}
        onClick={book}
      >
        <span>{phase === 'booking' ? 'Booking…' : pick ? `Book ${fmtTime.format(pick)}` : 'Pick a time'}</span>
        {pick && phase === 'pick' && <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />}
        {phase === 'booking' && <span aria-hidden="true" className="book-progress absolute inset-x-0 bottom-0 h-[3px] bg-on-action/70" />}
      </Button>

      <p className="mt-3 text-[12.5px] text-muted-foreground">
        Times in <span className="text-ink">{zone}</span>
        {!sameZone && pick && (
          <> · That's {fmtHostTime.format(pick)} for Priya in {HOST.place}</>
        )}
      </p>

      </div>

      {/* Confirmation */}
      <div
        aria-live="polite"
        className={cn(
          'absolute inset-0 z-20 grid place-items-center bg-surface p-6 text-center',
          'transition-[opacity,transform] duration-[260ms] ease-out',
          phase === 'done' ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-6 opacity-0',
        )}
      >
        {phase === 'done' && pick && (
          <div>
            <div className="relative mx-auto mb-4 grid size-18 place-items-center rounded-full bg-success-tint">
              <span aria-hidden="true" className="done-ring absolute inset-0 rounded-full border-2 border-gold" />
              <svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M5 12.5l4.5 4.5L19 7.5"
                  className="animate-draw fill-none stroke-success [stroke-dasharray:30] [stroke-dashoffset:30]"
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <h3 ref={doneHeading} tabIndex={-1} className="text-2xl outline-none">You're booked</h3>
            <p className="mt-1.5 text-ink">{day.long} · {fmtTime.format(pick)}</p>
            <p className="mt-1 mb-5 text-sm text-muted-foreground">
              with Priya Sharma{!sameZone && <> ({fmtHostTime.format(pick)} her time)</>}. An invite is on its way.
            </p>
            <Button variant="outline" onClick={again}>
              Book another time
            </Button>
          </div>
        )}
      </div>
    </section>
  )
}
