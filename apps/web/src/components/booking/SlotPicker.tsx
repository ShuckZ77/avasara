import { useMemo, useState } from 'react'
import { ChevronDown, Sun, Sunrise, Sunset } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DAY_PARTS, dayPart, timeFormatter, timeRange, type DayPart } from '@/lib/format'
import { track } from '@/lib/analytics'

// Each part of the day carries its own light: dawn gold, midday saffron, dusk rose (tokens.css).
const PART_STYLE: Record<DayPart, { Icon: typeof Sun; key: string }> = {
  Morning: { Icon: Sunrise, key: 'morning' },
  Afternoon: { Icon: Sun, key: 'afternoon' },
  Evening: { Icon: Sunset, key: 'evening' },
}

/**
 * Times for one day, grouped Morning / Afternoon / Evening (proven pattern, e.g. Practo),
 * at most `maxVisible` at once with a smooth "Show more" (progressive disclosure).
 * Remount with a new `key` when the day changes.
 */
interface Props {
  slots: Date[]
  timeZone: string
  /** Several, when the host offers times. */
  picked: Date | Date[] | null
  onPick: (slot: Date) => void
  /** Direction the guest moved (for the slide-in), 1 = forward in time. */
  dir?: 1 | -1
  maxVisible?: number
}

export function SlotPicker({ slots, timeZone, picked, onPick, dir = 1, maxVisible = 6 }: Props) {
  const fmt = useMemo(() => timeFormatter(timeZone), [timeZone])
  const groups = useMemo(() => {
    const g: Record<DayPart, Date[]> = { Morning: [], Afternoon: [], Evening: [] }
    for (const s of slots) g[dayPart(s, timeZone)].push(s)
    return g
  }, [slots, timeZone])

  const picks = [picked ?? []].flat()
  const isPicked = (s: Date) => picks.some((p) => p.getTime() === s.getTime())
  const initial = (picked instanceof Date && dayPart(picked, timeZone)) || DAY_PARTS.find((p) => groups[p].length > 0) || 'Morning'
  const [part, setPart] = useState<DayPart>(initial)
  const [open, setOpen] = useState(false)
  // Direction the times slide in from: the day change (prop) at first, then the tab the guest moved to.
  const [slide, setSlide] = useState<1 | -1>(dir)
  const partIdx = DAY_PARTS.indexOf(part)

  const list = groups[part]
  const shown = list.slice(0, maxVisible)
  const more = list.slice(maxVisible)
  // Keep a picked time from the hidden rows visible.
  const expanded = open || more.some(isPicked)

  if (slots.length === 0) {
    return <p className="py-8 text-center text-sm text-muted-foreground">No times left this day. Try another day.</p>
  }

  const slotBtn = (s: Date, i: number) => {
    const on = isPicked(s)
    return (
      <button
        key={s.getTime()}
        type="button"
        aria-pressed={on}
        onClick={() => onPick(s)}
        style={{ animationDelay: `${Math.min(i, 8) * 28}ms`, '--dir': slide } as React.CSSProperties}
        className={cn(
          'slot-in tabular rounded-[10px] py-2.5 text-[14.5px] whitespace-nowrap',
          'transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97]',
          on
            ? 'slot-picked border-2 border-accent-ink bg-action font-semibold text-on-action'
            : 'border border-line-strong hover:-translate-y-px hover:border-gold',
        )}
      >
        {fmt.format(s)}
      </button>
    )
  }

  return (
    // A container query: tabs adapt to the picker's own width (narrow cards on tablets), not the screen's.
    <div className="@container">
      <div
        role="group"
        aria-label="Part of day"
        className="relative grid grid-cols-3 gap-[var(--gap)] [--gap:0.375rem]"
        style={{ '--i': partIdx } as React.CSSProperties}
      >
        {/* The tinted highlight glides to the chosen part of the day and takes on its light. */}
        <span
          aria-hidden="true"
          className="part-glider pointer-events-none absolute inset-y-0 left-0 rounded-full border"
          style={{ backgroundColor: `var(--part-${PART_STYLE[part].key})`, borderColor: `var(--part-${PART_STYLE[part].key}-line)` }}
        />
        {DAY_PARTS.map((p) => {
          const list = groups[p]
          const n = list.length
          const on = p === part
          const { Icon } = PART_STYLE[p]
          const range = n ? timeRange(list[0], list[n - 1], timeZone) : 'None'
          return (
            <button
              key={p}
              type="button"
              aria-pressed={on}
              aria-label={n ? `${p}, ${n} ${n === 1 ? 'time' : 'times'}, ${range}` : `${p}, no times`}
              disabled={n === 0}
              onClick={() => {
                if (p === part) return
                setSlide(DAY_PARTS.indexOf(p) > partIdx ? 1 : -1)
                setPart(p)
                setOpen(false)
                track('part_of_day_switched', { part: p })
              }}
              className={cn(
                'relative z-10 flex min-w-0 items-center justify-center gap-1.5 rounded-full border px-2 py-1.5 pointer-coarse:py-2.5 text-[13px] font-semibold max-[359px]:px-0.5 max-[359px]:text-[12px] transition-[border-color,color,transform] duration-200 active:scale-[0.96]',
                on ? 'border-transparent text-ink' : 'border-line-strong text-muted-foreground hover:border-gold hover:text-ink',
                n === 0 && 'cursor-not-allowed opacity-40',
              )}
            >
              {/* Label only when the picker is narrow; the icon joins when there is room. */}
              <Icon className="hidden size-4 shrink-0 @sm:block" strokeWidth={1.5} aria-hidden="true" />
              <span className="truncate">{p}</span>
            </button>
          )
        })}
      </div>

      {/* One clear sentence instead of a bare number (owner feedback). */}
      <p key={'count-' + part} className="count-in mt-2.5 mb-2 text-[13px] text-muted-foreground" aria-live="polite">
        {list.length} {list.length === 1 ? 'time' : 'times'} open this {part.toLowerCase()}
      </p>

      <div key={part} role="group" aria-label={`${part} times`}>
        <div className="grid grid-cols-3 gap-2">{shown.map(slotBtn)}</div>
        {more.length > 0 && (
          <>
            <div className={cn('grid transition-[grid-template-rows] duration-300 ease-out', expanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
              <div className="overflow-hidden" inert={!expanded}>
                <div className="grid grid-cols-3 gap-2 pt-2">{more.map((s, i) => slotBtn(s, i))}</div>
              </div>
            </div>
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setOpen((o) => !o)}
              className="mx-auto mt-2 flex items-center gap-1 rounded-full px-3 py-1 text-[13px] font-medium text-accent-ink hover:underline"
            >
              {expanded ? 'Show fewer' : `Show ${more.length} more`}
              <ChevronDown className={cn('size-4 transition-transform duration-300', expanded && 'rotate-180')} aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    </div>
  )
}
