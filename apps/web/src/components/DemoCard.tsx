import { useMemo, useRef, useState } from 'react'
import { ArrowRight, CalendarClock } from 'lucide-react'
import { buildSlots } from '@core/slots.ts'
import { addDays, toZoned, zonedToUtc } from '@core/tz.ts'
import type { TimeRange, WeeklyHours } from '@core/types.ts'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

/**
 * Interactive preview of the guest booking flow on the landing page.
 * Uses the real slot engine with sample host data. Times show in the visitor's own time zone.
 */
const HOST = { name: 'Priya Sharma', initials: 'PS', timeZone: 'Asia/Kolkata', place: 'India' }
const HOURS: WeeklyHours[] = [1, 2, 3, 4, 5, 6].flatMap((weekday) => [
  { weekday, start: '10:00', end: '13:00' },
  { weekday, start: '15:00', end: '18:00' },
])
const DAYS_SHOWN = 5

/** Deterministic "already busy" blocks so the sample week looks lived-in. */
function sampleBusy(fromDate: string, days: number): TimeRange[] {
  const busy: TimeRange[] = []
  for (let i = 0; i < days; i++) {
    const d = addDays(fromDate, i)
    const n = Number(d.slice(8, 10))
    const at = (t: string) => zonedToUtc(d, t, HOST.timeZone)
    if (n % 2) busy.push({ start: at('11:00'), end: at('12:00') })
    if (n % 3 === 0) busy.push({ start: at('15:30'), end: at('16:30') })
    if (n % 4 === 1) busy.push({ start: at('17:00'), end: at('18:00') })
  }
  return busy
}

function detectTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || HOST.timeZone
  } catch {
    return HOST.timeZone
  }
}

function zoneName(tz: string, at: Date): string {
  try {
    const p = new Intl.DateTimeFormat('en-GB', { timeZone: tz, timeZoneName: 'long' }).formatToParts(at)
    return p.find((x) => x.type === 'timeZoneName')?.value ?? tz
  } catch {
    return tz
  }
}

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

  const fmtTime = useMemo(() => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: tz }), [tz])
  const fmtHostTime = useMemo(() => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: HOST.timeZone }), [])
  const fmtDow = useMemo(() => new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: tz }), [tz])
  const fmtLong = useMemo(() => new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz }), [tz])

  // Visitor-local days starting today, each with its free slots from the real engine.
  const days = useMemo(() => {
    const today = toZoned(now, tz).date
    const from = zonedToUtc(today, '00:00', tz)
    const to = zonedToUtc(addDays(today, DAYS_SHOWN), '00:00', tz)
    const { free } = buildSlots({
      rules: { durationMin: 30, minNoticeMin: 120, windowDays: 14 },
      hostTimeZone: HOST.timeZone,
      weeklyHours: HOURS,
      busy: sampleBusy(addDays(toZoned(from, HOST.timeZone).date, -1), DAYS_SHOWN + 2),
      bookings: booked,
      from,
      to,
      now,
    })
    return Array.from({ length: DAYS_SHOWN }, (_, i) => {
      const date = addDays(today, i)
      const noon = zonedToUtc(date, '12:00', tz)
      return {
        date,
        dow: i === 0 ? 'Today' : fmtDow.format(noon),
        dayNum: Number(date.slice(8, 10)),
        long: fmtLong.format(noon),
        slots: free.filter((s) => toZoned(s.start, tz).date === date).map((s) => s.start),
      }
    })
  }, [now, tz, booked, fmtDow, fmtLong])

  const firstOpen = days.findIndex((d) => d.slots.length > 0)
  const active = dayIdx ?? Math.max(firstOpen, 0)
  const day = days[active]
  const nextAvailable = firstOpen >= 0 ? { idx: firstOpen, at: days[firstOpen].slots[0] } : null
  const zone = zoneName(tz, now)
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
    window.setTimeout(() => setPhase('done'), 650)
  }

  function again() {
    if (pick) setBooked((b) => [...b, { start: pick, end: new Date(pick.getTime() + 30 * 60_000) }])
    setPick(null)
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
      {/* Host */}
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-action-tint font-semibold">{HOST.initials}</span>
        <div className="min-w-0">
          <p className="truncate font-semibold">{HOST.name}</p>
          <p className="truncate text-[13.5px] text-muted-foreground">30-min intro call · Google Meet</p>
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
      <div key={day.date} className="grid min-h-[6.5rem] grid-cols-3 content-start gap-2" role="group" aria-label="Pick a time">
        {day.slots.length === 0 && <p className="col-span-3 py-6 text-center text-sm text-muted-foreground">No times this day.</p>}
        {day.slots.map((s, i) => {
          const on = pick?.getTime() === s.getTime()
          return (
            <button
              key={s.getTime()}
              type="button"
              aria-pressed={on}
              onClick={() => setPick(s)}
              style={{ animationDelay: `${Math.min(i, 8) * 28}ms`, '--dir': dir } as React.CSSProperties}
              className={cn(
                'slot-in tabular rounded-[10px] py-2.5 text-[14.5px] whitespace-nowrap',
                'transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97]',
                on
                  ? 'slot-picked border-2 border-accent-ink bg-action font-semibold text-on-action'
                  : 'border border-line-strong hover:-translate-y-px hover:border-gold',
              )}
            >
              {fmtTime.format(s)}
            </button>
          )
        })}
      </div>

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
            <h3 className="text-2xl">You're booked</h3>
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
