import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarOff, X } from 'lucide-react'
import { AvasaraError } from '@core/model.ts'
import { toZoned } from '@core/tz.ts'
import type { WeeklyHours } from '@core/types.ts'
import { Button } from '@/components/ui/button'
import { HoursEditor } from '@/components/host/HoursEditor'
import { SaveStatus, type SaveState } from '@/components/host/SaveStatus'
import { badHours } from '@/data/rules'
import { getStore } from '@/data/store'
import { Tip } from '@/components/ui/tip'
import { useHostArea } from '@/hooks/useHostArea'
import { useMyBookings } from '@/hooks/useMyBookings'
import { DAYS_OFF_MAX, daysBetween, runLabel, runsOf, type Run } from '@/lib/days-off'
import { zoneLongName } from '@/lib/format'
import { sortHours } from '@/lib/hours'

const DATE = 'h-10 rounded-lg border border-input bg-surface px-2 aria-invalid:border-danger'

/** Bookings already made in the days off. Nothing is said while we don't know. */
function BookedThen({ from, to, tz }: Run & { tz: string }) {
  const { items } = useMyBookings()
  const [now] = useState(() => Date.now())
  const day = (ms: number) => toZoned(new Date(ms), tz).date
  const n = (items ?? []).filter((b) => b.status !== 'cancelled' && b.end.getTime() > now && day(b.start.getTime()) <= to && day(b.end.getTime() - 1) >= from).length
  return (
    <p role="status" className="text-[14px]">
      {n > 0 && <span className="mt-3 block">{n} {n === 1 ? 'booking is' : 'bookings are'} {from === to ? 'on this day' : 'in these days'}. {n === 1 ? 'It stays' : 'They stay'} booked. <Link to="/app/bookings" className="tap">See bookings</Link></span>}
    </p>
  )
}

/** Weekly hours and days off. */
export function Hours() {
  const { host, setHost } = useHostArea()
  const saved = sortHours(host.availability.weekly)
  const [weekly, setWeekly] = useState<WeeklyHours[]>(saved)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [added, setAdded] = useState<Run | null>(null)
  const [status, setStatus] = useState<SaveState & { daysOff?: boolean }>({ kind: 'idle' })
  const offBox = useRef<HTMLElement>(null)
  const tz = host.profile.timeZone
  const [today] = useState(() => toZoned(new Date(), tz).date)
  const daysOff = host.availability.overrides.filter((o) => o.ranges.length === 0).map((o) => o.date).filter((d) => d >= today)
  const dirty = JSON.stringify(sortHours(weekly)) !== JSON.stringify(saved)
  // What the two dates stand for, and what is wrong with them.
  const chosen: Run | null = from ? { from, to: to || from } : null
  const newDays = chosen && chosen.to >= from ? daysBetween(from, chosen.to) : []
  // While a year is being typed the browser gives 0002, then 0020.
  const problem = from && to >= '1000' && to < from ? 'To must be on or after From.'
    : new Set([...daysOff, ...newDays]).size > DAYS_OFF_MAX ? `You can plan up to ${DAYS_OFF_MAX} days off.` : ''
  const saving = status.kind === 'saving'
  const noted = problem ? null : chosen ?? added

  /** `done` runs once it is saved, also after "Try again". */
  async function run(op: () => ReturnType<ReturnType<typeof getStore>['saveHours']>, done: () => void, daysOff?: boolean) {
    setStatus({ kind: 'saving', daysOff })
    try {
      setHost(await op())
      setStatus({ kind: 'saved', daysOff })
      done()
    } catch (e) {
      setStatus({ kind: 'error', daysOff, message: e instanceof AvasaraError ? e.message : 'Something went wrong. Nothing was changed.', retry: () => void run(op, done, daysOff) })
    }
  }
  /** An edit ends "Saved", and "Try again", which would save the hours from before it. */
  const edit = (w: WeeklyHours[]) => { setWeekly(w); setStatus((s) => (s.daysOff || s.kind === 'saving' ? s : { kind: 'idle' })) }
  const saveWeek = () => run(() => getStore().saveHours(sortHours(weekly)), () => setWeekly((now) => (now === weekly ? sortHours(now) : now)))
  const addDaysOff = () => run(() => getStore().setDaysOff([...daysOff, ...newDays]), () => { setAdded(chosen); setFrom(''); setTo('') }, true)
  // One at a time: a second save started now would still have the first day in its list.
  const removeDaysOff = (r: Run, place: number) => saving ? undefined : run(() => getStore().setDaysOff(daysOff.filter((d) => d < r.from || d > r.to)), () => {
    setAdded(null)
    // The button is gone: on to the next one, or to the first field when none is left.
    setTimeout(() => {
      const left = offBox.current?.querySelectorAll<HTMLElement>('li button')
      ;(left?.[Math.min(place, left.length - 1)] ?? offBox.current?.querySelector('input'))?.focus()
    })
  }, true)

  return (
    <div className="enter">
      <h1 className="text-3xl">Hours</h1>
      <p className="mt-1 text-[14.5px] text-muted-foreground">When people can book you. Times in {zoneLongName(tz)} (change it in Profile).</p>

      <section aria-labelledby="h-week" className="mt-6 rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <h2 id="h-week" className="mb-4 font-sans text-[16px] font-semibold">Weekly hours</h2>
        <HoursEditor value={weekly} onChange={edit} />
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button variant="action" disabled={!dirty || badHours(weekly) || saving} onClick={saveWeek}>Save hours</Button>
          {dirty && <Button variant="ghost" onClick={() => edit(saved)}>Undo changes</Button>}
          <SaveStatus state={status.daysOff || (status.kind === 'saved' && dirty) ? { kind: 'idle' } : status} />
        </div>
      </section>

      <section ref={offBox} aria-labelledby="h-off" className="mt-6 rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <h2 id="h-off" className="flex items-center gap-2 font-sans text-[16px] font-semibold"><CalendarOff className="size-4 text-accent-ink" aria-hidden="true" />Days off</h2>
        <p className="mt-1 text-[14px] text-muted-foreground">Holidays or busy days. No one can book you on these dates.</p>
        {/* A form, so the browser itself refuses a date before today. */}
        <form className="mt-4 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void addDaysOff() }}>
          <label className="grid gap-1.5 text-[14px] font-medium">From
            <input type="date" min={today} value={from} onChange={(e) => setFrom(e.target.value)} className={DATE} />
          </label>
          <label className="grid gap-1.5 text-[14px] font-medium">To (optional)
            <input type="date" min={from || today} value={to} onChange={(e) => setTo(e.target.value)} aria-invalid={problem ? true : undefined} aria-describedby={problem ? 'off-problem' : undefined} className={DATE} />
          </label>
          <Button type="submit" variant="outline" disabled={!!problem || newDays.every((d) => daysOff.includes(d)) || saving}>{to && to !== from ? 'Add days off' : 'Add day off'}</Button>
        </form>
        {problem && <p id="off-problem" role="alert" className="mt-2 text-[13px] text-danger">{problem}</p>}
        {noted && <BookedThen {...noted} tz={tz} />}
        {status.daysOff && !(status.kind === 'saved' && from) && <div className="mt-2"><SaveStatus state={status} /></div>}
        {daysOff.length > 0 ? (
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Upcoming days off">
            {runsOf(daysOff).map((r, i) => (
              <li key={r.from} className="flex items-center gap-1 rounded-full border border-line-strong bg-paper py-1 pr-1 pl-3 text-[14px]">
                {runLabel(r, today.slice(0, 4))}
                <Tip text={`Open ${r.to === r.from ? 'this day' : 'these days'} for bookings again`}><button type="button" aria-label={`Remove ${runLabel(r, today.slice(0, 4), 'long')}`} aria-disabled={saving} onClick={() => removeDaysOff(r, i)} className="tap grid size-7 place-items-center rounded-full hover:bg-muted">
                  <X className="size-3.5" aria-hidden="true" />
                </button></Tip>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-[14px] text-muted-foreground">No days off planned.</p>
        )}
      </section>
    </div>
  )
}
