import { useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DAY_PARTS, dayPart, timeFormatter, type DayPart } from '@/lib/format'

/**
 * Times for one day, grouped Morning / Afternoon / Evening (proven pattern, e.g. Practo),
 * at most `maxVisible` at once with a smooth "Show more" (progressive disclosure).
 * Remount with a new `key` when the day changes.
 */
interface Props {
  slots: Date[]
  timeZone: string
  picked: Date | null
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

  const initial = (picked && dayPart(picked, timeZone)) || DAY_PARTS.find((p) => groups[p].length > 0) || 'Morning'
  const [part, setPart] = useState<DayPart>(initial)
  const [open, setOpen] = useState(false)

  const list = groups[part]
  const shown = list.slice(0, maxVisible)
  const more = list.slice(maxVisible)
  // Keep a picked time from the hidden rows visible.
  const expanded = open || (!!picked && more.some((s) => s.getTime() === picked.getTime()))

  if (slots.length === 0) {
    return <p className="py-8 text-center text-sm text-muted-foreground">No times left this day. Try another day.</p>
  }

  const slotBtn = (s: Date, i: number) => {
    const on = picked?.getTime() === s.getTime()
    return (
      <button
        key={s.getTime()}
        type="button"
        aria-pressed={on}
        onClick={() => onPick(s)}
        style={{ animationDelay: `${Math.min(i, 8) * 28}ms`, '--dir': dir } as React.CSSProperties}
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
    <div>
      <div role="group" aria-label="Part of day" className="mb-3 flex gap-1.5">
        {DAY_PARTS.map((p) => {
          const n = groups[p].length
          const on = p === part
          return (
            <button
              key={p}
              type="button"
              aria-pressed={on}
              disabled={n === 0}
              onClick={() => { setPart(p); setOpen(false) }}
              className={cn(
                'flex-1 rounded-full border px-2 py-1.5 text-[12.5px] transition-colors duration-150',
                on ? 'border-accent-ink bg-action-tint font-semibold text-ink' : 'border-line-strong text-muted-foreground hover:border-gold hover:text-ink',
                n === 0 && 'cursor-not-allowed opacity-40',
              )}
            >
              {p} <span className="tabular opacity-70">{n}</span>
            </button>
          )
        })}
      </div>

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
