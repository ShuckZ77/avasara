import { useEffect, useRef } from 'react'
import { BellRing, CalendarClock, Mail, MessageCircle, Phone, StickyNote, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { HostNote } from '@/components/host/HostNote'
import { Button } from '@/components/ui/button'
import { PHONE_CALL } from '@core/model.ts'
import type { HostBooking } from '@/data/store'
import { Tip } from '@/components/ui/tip'
import { timeFormatter } from '@/lib/format'
import { emailTo, reminderText, whatsAppTo } from '@/lib/host-messages'
import { cn } from '@/lib/utils'

/** Thumb-sized (40 px) contact buttons. */
const action = 'gap-1 px-2 sm:gap-1.5 sm:px-3 text-[14px] text-ink no-underline [&_svg]:size-3.5'

/** One booking for the host: time, guest, contact buttons, notes, move and cancel. `remindAs`: the host's name, to offer a
 *  ready-written reminder (opens WhatsApp or the host's email app; the host presses Send). `isNew`: made since the last visit here. `found`: the host came for this one, from an alert. */
export function BookingItem({ b, timeZone, onCancel, remindAs, lastTime, isNew, found, compact = false }: { b: HostBooking; timeZone: string; onCancel?: (b: HostBooking) => void; remindAs?: string; lastTime?: { day: string; text: string }; isNew?: boolean; found?: boolean; compact?: boolean }) {
  const t = timeFormatter(timeZone)
  const cancelled = b.status === 'cancelled'
  const digits = b.guestPhone?.replace(/\D/g, '') ?? ''
  const onWhatsApp = digits.length >= 8
  const reminder = remindAs && !cancelled ? reminderText(b, remindAs, timeZone) : ''
  const card = useRef<HTMLLIElement>(null)
  useEffect(() => { if (found) { card.current?.focus({ preventScroll: true }); card.current?.scrollIntoView({ block: 'center' }) } }, [found])
  return (
    // Phones and tablets: time on top, details full width, then Move and Cancel in a row. From 1024 px: time | details | Move, Cancel.
    <li ref={card} tabIndex={found ? -1 : undefined} className={cn('grid grid-cols-[1fr_auto] items-start gap-x-3 gap-y-1.5 rounded-xl border bg-surface px-4 py-3 lg:grid-cols-[6.5rem_1fr_auto]', cancelled ? 'border-dashed border-line opacity-70' : 'border-line', found && 'border-gold outline-2 outline-gold')}>
      <div className="tabular order-1 text-[14px] font-semibold">
        {t.format(b.start)}
        <span className="ml-1.5 text-[12.5px] font-normal text-muted-foreground lg:ml-0 lg:block">{b.durationMin} min</span>
      </div>
      <div className="order-3 col-span-2 min-w-0 lg:order-2 lg:col-span-1">
        <p className="flex flex-wrap items-center gap-2 font-medium">
          <span className={cn(cancelled && 'line-through')}>{b.guestName}</span>
          {isNew && <span className="rounded-full bg-action-tint px-2 py-0.5 text-[12px] font-semibold text-accent-ink">New</span>}
          {cancelled && <span className="rounded-full bg-danger-tint px-2 py-0.5 text-[12px] text-danger">Cancelled</span>}
        </p>
        <p className="text-[13.5px] text-muted-foreground">{b.eventTitle} · {b.meeting}</p>
        {!compact && (
          <>
            <p className="flex flex-wrap gap-x-3 text-[13.5px] text-muted-foreground">
              <span className="min-w-0 break-words">{b.guestEmail}</span>{b.guestPhone && <span>{b.guestPhone}</span>}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {b.meeting === PHONE_CALL && digits && (
                // tel: link; the "+" and country code stay in the number: https://www.rfc-editor.org/rfc/rfc3966
                <Button variant="outline" asChild className={action}><a href={`tel:${b.guestPhone!.replace(/[^\d+]/g, '')}`} aria-label={`Call ${b.guestName}, ${b.guestPhone}`}><Phone aria-hidden="true" />Call</a></Button>
              )}
              {onWhatsApp && (
                // WhatsApp click-to-chat: https://faq.whatsapp.com/5913398998672934
                <Button variant="outline" asChild className={action}><a href={`https://wa.me/${digits}`} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${b.guestName}, ${b.guestPhone}`}><MessageCircle aria-hidden="true" />WhatsApp</a></Button>
              )}
              {reminder && (
                <Tip text={`Opens ${onWhatsApp ? 'WhatsApp' : 'your email app'} with a message ready. You press Send.`}><Button variant="secondary" asChild className={cn(action, 'border-accent-ink font-semibold')}><a href={onWhatsApp ? whatsAppTo(digits, reminder) : emailTo(b.guestEmail, `Reminder: ${b.eventTitle}`, reminder)} target="_blank" rel="noopener noreferrer" aria-label={`Remind ${b.guestName} ${onWhatsApp ? 'on WhatsApp' : 'by email'}`}><BellRing aria-hidden="true" />Remind</a></Button></Tip>
              )}
              {b.guestEmail && <Button variant="outline" asChild className={action}><a href={`mailto:${b.guestEmail}`} aria-label={`Email ${b.guestName}`}><Mail aria-hidden="true" />Email</a></Button>}
            </div>
          </>
        )}
        {!compact && b.notes && <p className="mt-2.5 flex items-start gap-1.5 text-[13.5px]"><StickyNote className="mt-0.5 size-3.5 shrink-0 text-gold-ink" aria-hidden="true" /><span className="min-w-0 break-words"><span className="text-muted-foreground">From the guest: </span>{b.notes}</span></p>}
        {!compact && <HostNote b={b} lastTime={lastTime} />}
      </div>
      {onCancel && !cancelled && (
        <div className="order-4 col-span-2 -mx-3 -mb-1.5 flex items-start gap-0.5 lg:order-3 lg:col-span-1 lg:mx-0 lg:-my-1.5">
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
