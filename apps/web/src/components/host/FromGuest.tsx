import { useState } from 'react'
import { StickyNote } from 'lucide-react'
import type { HostBooking } from '@/data/store'
import { cn } from '@/lib/utils'

/** What the guest wrote when they booked: their answers to the host's questions, then their note. */
export function FromGuest({ b }: { b: HostBooking }) {
  const [all, setAll] = useState(false)
  const answers = b.answers ?? []
  const more = answers.length > 2
  // Cut only when there is a button to read the rest.
  const long = answers.slice(0, 2).some(({ a }) => a.length > 200 || a.split('\n').length > 4)
  return (
    <>
      {answers.length > 0 && (
        <div className="mt-2.5 text-[13.5px]">
          <dl className="grid gap-1.5">
            {(all ? answers : answers.slice(0, 2)).map(({ q, a }, i) => (
              <div key={i}>
                <dt className="wrap-anywhere text-muted-foreground">{q}</dt>
                <dd className={cn('wrap-anywhere whitespace-pre-line', !all && (more || long) && 'line-clamp-4')}>{a}</dd>
              </div>
            ))}
          </dl>
          {(more || long) && (
            <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="tap mt-1.5 text-[13px] font-medium text-accent-ink">
              {more ? all ? 'Show fewer answers' : `Show all ${answers.length} answers` : all ? 'Show less of the answer' : 'Show all of the answer'}{' '}<span className="sr-only">from {b.guestName}</span>
            </button>
          )}
        </div>
      )}
      {b.notes && <p className="mt-2.5 flex items-start gap-1.5 text-[13.5px]"><StickyNote className="mt-0.5 size-3.5 shrink-0 text-gold-ink" aria-hidden="true" /><span className="min-w-0 break-words"><span className="text-muted-foreground">{b.source === 'host' ? 'Note when you booked: ' : 'From the guest: '}</span>{b.notes}</span></p>}
    </>
  )
}
