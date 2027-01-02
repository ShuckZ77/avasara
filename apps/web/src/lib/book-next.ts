// "Book next": the host books the next meeting for someone who was here before, on their own booking page. Handed over in
// the page's state, never in the address.
import type { EventType } from '@core/model.ts'
import type { HostBooking } from '@/data/store'

export interface BookFor { name: string; email: string; phone?: string; /** The meeting type. */ slug: string }

/** The same meeting, if guests can still book it. */
export function bookFor(b: HostBooking, eventTypes: EventType[]): BookFor | null {
  const type = eventTypes.find((e) => e.active && e.title === b.eventTitle && e.durationMin === b.durationMin && e.meeting === b.meeting)
  return type ? { name: b.guestName, email: b.guestEmail, phone: b.guestPhone, slug: type.slug } : null
}
