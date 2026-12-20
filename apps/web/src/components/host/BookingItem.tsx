import { BellRing, CalendarClock, Mail, MessageCircle, StickyNote, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { HostNote } from '@/components/host/HostNote'
import { Button } from '@/components/ui/button'
import type { HostBooking } from '@/data/store'
import { Tip } from '@/components/ui/tip'
import { timeFormatter } from '@/lib/format'
import { emailTo, reminderText, whatsAppTo } from '@/lib/host-messages'
import { cn } from '@/lib/utils'

/** One booking for the host: time, guest, contact links, notes, cancel. `remindAs`: the host's name, to offer a
 *  ready-written reminder (opens WhatsApp or the host's email app; the host presses Send). */
export function BookingItem({ b, timeZone, onCancel, remindAs, lastTime, compact = false }: { b: HostBooking; timeZone: string; onCancel?: (b: HostBooking) => void; remindAs?: string; lastTime?: { day: string; text: string }; compact?: boolean }) {
  const t = timeFormatter(timeZone)
  const cancelled = b.status === 'cancelled'
  const digits = b.guestPhone?.replace(/\D/g, '') ?? ''
  const reminder = remindAs && !cancelled ? reminderText(b, remindAs, timeZone) : ''
  return (
    // Phones: time on top, details full width, then Move and Cancel in a row. Wider: time | details | Move, Cancel.
    <li className={cn('grid grid-cols-[1fr_auto] items-start gap-x-3 gap-y-1.5 rounded-xl border bg-surface px-4 py-3 sm:grid-cols-[6.5rem_1fr_auto]', cancelled ? 'border-dashed border-line opacity-70' : 'border-line')}>
      <div className="tabular order-1 text-[14px] font-semibold">
        {t.format(b.start)}
        <span className="ml-1.5 text-[12.5px] font-normal text-muted-foreground sm:ml-0 sm:block">{b.durationMin} min</span>
      </div>
      <div className="order-3 col-span-2 min-w-0 sm:order-2 sm:col-span-1">
        <p className="flex flex-wrap items-center gap-2 font-medium">
          <span className={cn(cancelled && 'line-through')}>{b.guestName}</span>
          {cancelled && <span className="rounded-full bg-danger-tint px-2 py-0.5 text-[12px] text-danger">Cancelled</span>}
        </p>
        <p className="text-[13.5px] text-muted-foreground">{b.eventTitle} · {b.meeting}</p>
        {!compact && (
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13.5px]">
            {b.guestEmail && <a href={`mailto:${b.guestEmail}`} className="inline-flex items-center gap-1"><Mail className="size-3.5" aria-hidden="true" />{b.guestEmail}</a>}
            {digits.length >= 8 && (
              // WhatsApp click-to-chat: https://faq.whatsapp.com/5913398998672934
              <a href={`https://wa.me/${digits}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1"><MessageCircle className="size-3.5" aria-hidden="true" />{b.guestPhone}</a>
            )}
            {reminder && (
              <Tip text={`Opens ${digits.length >= 8 ? 'WhatsApp' : 'your email app'} with a message ready. You press Send.`}><a href={digits.length >= 8 ? whatsAppTo(digits, reminder) : emailTo(b.guestEmail, `Reminder: ${b.eventTitle}`, reminder)} target="_blank" rel="noopener noreferrer" aria-label={`Send ${b.guestName} a reminder ${digits.length >= 8 ? 'on WhatsApp' : 'by email'}`} className="inline-flex items-center gap-1 font-medium">
                <BellRing className="size-3.5" aria-hidden="true" />Remind{digits.length >= 8 ? ' on WhatsApp' : ' by email'}
              </a></Tip>
            )}
          </div>
        )}
        {!compact && b.notes && <p className="mt-1.5 flex items-start gap-1.5 text-[13.5px]"><StickyNote className="mt-0.5 size-3.5 shrink-0 text-gold-ink" aria-hidden="true" /><span className="min-w-0 break-words"><span className="text-muted-foreground">From the guest: </span>{b.notes}</span></p>}
        {!compact && <HostNote b={b} lastTime={lastTime} />}
      </div>
      {onCancel && !cancelled && (
        <div className="order-4 col-span-2 -mx-3 -mb-1.5 flex items-start gap-0.5 sm:order-3 sm:col-span-1 sm:mx-0 sm:-my-1.5">
          <Tip text="Pick another free time. Google moves the event and tells the guest."><Button variant="ghost" asChild>
            <Link to={`/app/bookings/${b.id}/move`} aria-label={`Move booking with ${b.guestName}`} className="text-ink no-underline"><CalendarClock className="size-4" aria-hidden="true" />Move</Link>
          </Button></Tip>
          <Tip text="Free this time again. We ask first."><Button variant="ghost" onClick={() => onCancel(b)} aria-label={`Cancel booking with ${b.guestName}`} className="text-danger">
            <X className="size-4" aria-hidden="true" />Cancel
          </Button></Tip>
        </div>
      )}
    </li>
  )
}
