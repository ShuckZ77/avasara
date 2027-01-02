import { StickyNote } from 'lucide-react'
import type { HostBooking } from '@/data/store'

/** What the guest wrote when they booked. */
export function FromGuest({ b }: { b: HostBooking }) {
  if (!b.notes) return null
  return <p className="mt-2.5 flex items-start gap-1.5 text-[13.5px]"><StickyNote className="mt-0.5 size-3.5 shrink-0 text-gold-ink" aria-hidden="true" /><span className="min-w-0 break-words"><span className="text-muted-foreground">{b.source === 'host' ? 'Note when you booked: ' : 'From the guest: '}</span>{b.notes}</span></p>
}
