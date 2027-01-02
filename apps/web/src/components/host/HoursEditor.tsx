import { useEffect, useId, useRef, useState } from 'react'
import { Plus, X } from 'lucide-react'
import type { WeeklyHours } from '@core/types.ts'
import { SaveStatus } from '@/components/host/SaveStatus'
import { clockLabel, nextRange, PRESETS, rangeProblem } from '@/lib/hours'
import { cn } from '@/lib/utils'

const DAYS = [
  { weekday: 1, short: 'Mon', long: 'Monday' },
  { weekday: 2, short: 'Tue', long: 'Tuesday' },
  { weekday: 3, short: 'Wed', long: 'Wednesday' },
  { weekday: 4, short: 'Thu', long: 'Thursday' },
  { weekday: 5, short: 'Fri', long: 'Friday' },
  { weekday: 6, short: 'Sat', long: 'Saturday' },
  { weekday: 0, short: 'Sun', long: 'Sunday' },
]
// 30-minute steps from 06:00 to 23:30, plus 24:00 as an end time.
const TIMES = Array.from({ length: 36 }, (_, i) => {
  const m = 6 * 60 + i * 30
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
})

/** Hours saved some other way may not be in the list: the select would then show its first time instead. */
const timesWith = (times: string[], saved: string) => (times.includes(saved) ? times : [...times, saved].sort())

const ORDINAL = ['first', 'second', 'third', 'fourth', 'fifth']
const timeLabel = (t: string) => (t === '24:00' ? 'Midnight' : clockLabel(t))
const SELECT = 'min-w-0 flex-1 rounded-lg border border-input bg-surface px-1.5 max-[399px]:px-0.5 py-1.5 pointer-coarse:py-2.5 aria-invalid:border-danger sm:flex-none'
const ROW = 'sm:min-h-[34px] sm:pointer-coarse:min-h-[42px]' // as high as the times beside it

/** Weekly hours: one or two ranges a day. More than two (saved some other way) are shown too, so a save never loses one. */
export function HoursEditor({ value, onChange }: { value: WeeklyHours[]; onChange: (v: WeeklyHours[]) => void }) {
  const id = useId()
  // Both count only while `value` is still the one they made: an undo, a preset or a save ends them.
  const [changed, setChanged] = useState<{ weekday: number; at: WeeklyHours[] }>()
  const [copied, setCopied] = useState<{ before: WeeklyHours[]; at: WeeklyHours[] }>()
  const focusNext = useRef('')
  useEffect(() => {
    if (!focusNext.current) return
    const el = document.getElementById(focusNext.current)
    ;(el instanceof HTMLDivElement ? el.querySelector('button') : el)?.focus()
    focusNext.current = ''
  })

  const of = (weekday: number) => value.filter((w) => w.weekday === weekday)
  const put = (next: (weekday: number) => WeeklyHours[]) => {
    const all = DAYS.flatMap((d) => next(d.weekday))
    onChange(all)
    return all
  }
  const set = (weekday: number, ranges: WeeklyHours[]) => setChanged({ weekday, at: put((d) => (d === weekday ? ranges : of(d))) })

  const source = changed?.at === value ? of(changed.weekday) : []
  const times = (day: WeeklyHours[]) => day.map((w) => w.start + w.end).sort().join()
  const canCopy = source.length > 0 && !source.some((_, i) => rangeProblem(source, i)) && value.some((w) => times(of(w.weekday)) !== times(source))
  const undo = copied?.at === value ? copied.before : null

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Quick presets">
        {PRESETS.map((p) => (
          <button key={p.name} type="button" onClick={() => onChange(p.hours)} className="rounded-full border border-line-strong px-3 py-1.5 pointer-coarse:py-2.5 text-[13px] hover:border-gold">
            {p.name}
          </button>
        ))}
      </div>
      <ul className="grid gap-2">
        {DAYS.map((d) => {
          const day = of(d.weekday)
          const on = day.length > 0
          const more = day.length === 1 && nextRange(day[0])
          const key = (i: number, part: string) => `${id}-${d.weekday}-${i}-${part}`
          const change = (i: number, part: Partial<WeeklyHours>) => set(d.weekday, day.map((r, j) => (j === i ? { ...r, ...part } : r)))
          return (
            <li key={d.weekday} className={cn('flex flex-wrap items-start gap-x-2 gap-y-1.5 rounded-xl border px-3 max-[359px]:px-2 py-2', on ? 'border-line-strong bg-surface' : 'border-line')}>
              <label className={cn('tap flex w-14 cursor-pointer items-center gap-2 text-[14px] font-medium', on && ROW)}>
                <input
                  type="checkbox"
                  checked={on}
                  onChange={(e) => set(d.weekday, e.target.checked ? [{ weekday: d.weekday, start: '09:00', end: '17:00' }] : [])}
                  className="size-4 accent-[var(--accent-ink)]"
                  aria-label={`${d.long} available`}
                />
                {d.short}
              </label>
              {on ? (
                // On a phone the times get a line of their own; "Add hours" stays beside the day.
                <div className="relative z-[1] order-last grid w-full grid-cols-1 gap-1.5 text-[14px] sm:order-none sm:w-auto sm:flex-1">
                  {day.map((r, i) => {
                    const problem = rangeProblem(day, i)
                    const name = `${d.long}, ${ORDINAL[i] ?? `${i + 1}th`} hours`
                    const field = { 'aria-invalid': problem ? true : undefined, 'aria-describedby': problem ? key(i, 'problem') : undefined, className: SELECT }
                    return (
                      <div key={i}>
                        <div className="flex items-center gap-1.5 max-[399px]:gap-1">
                          <select id={key(i, 'start')} aria-label={`${name}, start`} value={r.start} onChange={(e) => change(i, { start: e.target.value })} {...field}>
                            {timesWith(TIMES, r.start).map((t) => <option key={t} value={t}>{clockLabel(t)}</option>)}
                          </select>
                          <span className="text-muted-foreground">to</span>
                          <select aria-label={`${name}, end`} value={r.end} onChange={(e) => change(i, { end: e.target.value })} {...field}>
                            {timesWith([...TIMES.slice(1), '24:00'], r.end).map((t) => <option key={t} value={t}>{timeLabel(t)}</option>)}
                          </select>
                          {day.length > 1 && (
                            <button
                              type="button"
                              aria-label={`Remove ${d.long} ${timeLabel(r.start)} to ${timeLabel(r.end)}`}
                              onClick={() => {
                                const left = day.filter((_, j) => j !== i)
                                focusNext.current = left.length === 1 && nextRange(left[0]) ? key(0, 'add') : key(Math.min(i, left.length - 1), 'start')
                                set(d.weekday, left)
                              }}
                              className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-ink pointer-coarse:size-10 max-[359px]:w-7"
                            >
                              <X className="size-4" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                        {problem && <p id={key(i, 'problem')} role="alert" className="mt-1 text-[13px] text-danger">{problem}</p>}
                      </div>
                    )
                  })}
                </div>
              ) : (
                <span className="self-center text-[14px] text-muted-foreground">Not available</span>
              )}
              {more && (
                <button
                  id={key(0, 'add')}
                  type="button"
                  aria-label={`Add more hours on ${d.long}`}
                  onClick={() => { focusNext.current = key(1, 'start'); set(d.weekday, [...day, more]) }}
                  className={cn('tap ml-auto inline-flex items-center gap-1 text-[13.5px] font-medium text-accent-ink', ROW)}
                >
                  <Plus className="size-3.5" aria-hidden="true" />Add hours
                </button>
              )}
            </li>
          )
        })}
      </ul>
      {(canCopy || undo) && (
        <div id={`${id}-copy`} className="mt-3 flex flex-wrap items-center gap-x-3">
          {canCopy && (
            <button
              type="button"
              onClick={() => {
                focusNext.current = `${id}-copy`
                setCopied({ before: value, at: put((d) => of(d).length ? source.map((r) => ({ ...r, weekday: d })) : []) })
              }}
              className="tap text-left text-[14px] font-medium text-accent-ink underline underline-offset-2"
            >
              Copy {DAYS.find((d) => d.weekday === changed?.weekday)?.long}’s hours to all open days
            </button>
          )}
          <SaveStatus state={undo ? { kind: 'saved', message: 'Copied.', undo: () => { focusNext.current = `${id}-copy`; onChange(undo) } } : { kind: 'idle' }} />
        </div>
      )}
    </div>
  )
}
