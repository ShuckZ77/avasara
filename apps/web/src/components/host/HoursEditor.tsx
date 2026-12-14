import type { WeeklyHours } from '@core/types.ts'
import { PRESETS } from '@/lib/hours'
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
const label = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, 0, 1, h, m)))
}


/** One time range per day (more ranges per day come with the full Availability page). */
export function HoursEditor({ value, onChange }: { value: WeeklyHours[]; onChange: (v: WeeklyHours[]) => void }) {
  const byDay = new Map(value.map((w) => [w.weekday, w]))
  const set = (weekday: number, next: WeeklyHours | null) => {
    const rest = value.filter((w) => w.weekday !== weekday)
    onChange(next ? [...rest, next].sort((a, b) => ((a.weekday + 6) % 7) - ((b.weekday + 6) % 7)) : rest)
  }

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
          const h = byDay.get(d.weekday)
          const on = !!h
          const bad = h && !(h.end > h.start)
          return (
            <li key={d.weekday} className={cn('flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-xl border px-3 py-2', on ? 'border-line-strong bg-surface' : 'border-line')}>
              <label className="tap flex w-14 cursor-pointer items-center gap-2 text-[14px] font-medium">
                <input
                  type="checkbox"
                  checked={on}
                  onChange={(e) => set(d.weekday, e.target.checked ? { weekday: d.weekday, start: '09:00', end: '17:00' } : null)}
                  className="size-4 accent-[var(--accent-ink)]"
                  aria-label={`${d.long} available`}
                />
                {d.short}
              </label>
              {on ? (
                <div className="flex items-center gap-1.5 text-[14px]">
                  <select aria-label={`${d.long} start`} value={h.start} onChange={(e) => set(d.weekday, { ...h, start: e.target.value })} className="rounded-lg border border-input bg-surface px-1.5 py-1.5 pointer-coarse:py-2.5">
                    {TIMES.map((t) => <option key={t} value={t}>{label(t)}</option>)}
                  </select>
                  <span className="text-muted-foreground">to</span>
                  <select aria-label={`${d.long} end`} value={h.end} onChange={(e) => set(d.weekday, { ...h, end: e.target.value })} className="rounded-lg border border-input bg-surface px-1.5 py-1.5 pointer-coarse:py-2.5">
                    {[...TIMES.slice(1), '24:00'].map((t) => <option key={t} value={t}>{t === '24:00' ? 'Midnight' : label(t)}</option>)}
                  </select>
                  {bad && <span className="text-[13px] text-danger">End must be after start</span>}
                </div>
              ) : (
                <span className="text-[14px] text-muted-foreground">Not available</span>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
