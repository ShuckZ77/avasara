import { CalendarClock, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Tip } from '@/components/ui/tip'
import type { HostBooking } from '@/data/store'

/** What the host can do with one booking. */
export function BookingActions({ b, onCancel }: { b: HostBooking; onCancel?: (b: HostBooking) => void }) {
  if (!onCancel || b.status === 'cancelled') return null
  return (
    <div className="order-4 col-span-2 -mx-3 -mb-1.5 flex items-start gap-0.5 lg:order-3 lg:col-span-1 lg:mx-0 lg:-my-1.5">
      <Tip text="Pick another free time. Google moves the event and tells the guest."><Button variant="ghost" asChild>
        <Link to={`/app/bookings/${b.id}/move`} aria-label={`Move booking with ${b.guestName}`} className="text-ink no-underline"><CalendarClock className="size-4" aria-hidden="true" />Move</Link>
      </Button></Tip>
      <Tip text="Free this time again. We ask first."><Button variant="ghost" onClick={() => onCancel(b)} aria-label={`Cancel booking with ${b.guestName}`} className="text-danger">
        <X className="size-4" aria-hidden="true" />Cancel
      </Button></Tip>
    </div>
  )
}
