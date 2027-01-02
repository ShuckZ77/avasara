import type { ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

/** A closed part of a long form: its name and what it is set to now. Its fields stay in the form while closed. */
export function SummaryRow({ id, title, summary, open, onToggle, children }: { id: string; title: string; summary: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <div data-row={id}>
      <button type="button" aria-expanded={open} aria-controls={`row-${id}`} onClick={onToggle} className="flex min-h-14 w-full items-center gap-3 rounded-xl px-4 py-2.5 text-left transition-colors hover:bg-muted">
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold">{title}</span>{' '}
          <span className="line-clamp-2 text-[13.5px] wrap-anywhere text-muted-foreground">{summary}</span>
        </span>
        <ChevronDown className={cn('size-4 shrink-0 transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>
      <div id={`row-${id}`} hidden={!open} className="px-4 pt-1 pb-4">{children}</div>
    </div>
  )
}
