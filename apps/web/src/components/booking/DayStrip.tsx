import { useRef } from 'react'
import { cn } from '@/lib/utils'

export interface DayItem {
  date: string
  /** "Today", "Mon" … */
  label: string
  dayNum: number
  /** "Monday, 14 December" for screen readers */
  long: string
  count: number
  /** Today: the word from 640 px up; a small dot on phones, where the word does not fit seven columns. */
  isToday?: boolean
}

/**
 * Equal-width day buttons that always fit (even at 320 px), with a highlight that glides
 * to the selected day. Arrow keys move between open days.
 */
export function DayStrip({ days, active, onSelect, className }: { days: DayItem[]; active: number; onSelect: (i: number) => void; className?: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const n = days.length

  function onKey(e: React.KeyboardEvent) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const step = e.key === 'ArrowRight' ? 1 : -1
    let i = active
    do i += step
    while (i >= 0 && i < n && days[i].count === 0)
    if (i >= 0 && i < n) {
      onSelect(i)
      refs.current[i]?.focus()
    }
  }

  return (
    <div
      role="group"
      aria-label="Pick a day"
      onKeyDown={onKey}
      className={cn('relative grid gap-[var(--gap)] [--gap:0.375rem] sm:[--gap:0.5rem]', className)}
      style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, '--i': active, '--n': n } as React.CSSProperties}
    >
      <span aria-hidden="true" className="day-glider pointer-events-none absolute inset-y-0 left-0 rounded-[10px] border-2 border-accent-ink bg-action-tint" />
      {days.map((d, i) => {
        const off = d.count === 0
        const on = i === active
        return (
          <button
            key={d.date}
            ref={(el) => { refs.current[i] = el }}
            type="button"
            aria-pressed={on}
            aria-label={`${d.isToday ? 'Today, ' : ''}${d.long}, ${off ? 'no times' : `${d.count} times`}`}
            tabIndex={on ? 0 : -1}
            disabled={off}
            onClick={() => onSelect(i)}
            className={cn(
              'relative z-10 min-w-0 rounded-[10px] border py-2 text-center transition-[border-color,opacity,transform] duration-150 active:scale-[0.97]',
              on ? 'border-transparent' : 'border-line-strong hover:border-gold',
              off && 'cursor-not-allowed opacity-40',
            )}
          >
            {d.isToday && <span aria-hidden="true" className="absolute top-1 right-1 size-1.5 rounded-full bg-gold sm:hidden" />}
            <span className="block truncate text-[12px] font-medium text-muted-foreground">
              {d.isToday ? <><span className="sm:hidden">{d.label}</span><span className="max-sm:hidden">Today</span></> : d.label}
            </span>
            <span className="tabular block text-[17px] leading-tight font-semibold">{d.dayNum}</span>
            <span className="mt-0.5 block truncate text-[12px] text-muted-foreground max-sm:hidden md:max-lg:hidden">{off ? 'Off' : `${d.count} free`}</span>
          </button>
        )
      })}
    </div>
  )
}
