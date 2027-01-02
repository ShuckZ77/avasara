import { useEffect, useRef } from 'react'
import { Check, Mail, MessageCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { EventType } from '@core/model.ts'
import { Button } from '@/components/ui/button'
import type { BookingReceipt } from '@/data/store'
import { firstName } from '@/lib/first-name'
import { emailTo, nextText, waNumber, whatsAppTo } from '@/lib/host-messages'
import { manageLinkFor } from '@/lib/links'

/** The confirmation when a host booked for someone ("Book next"): a message to tell them, in place of the guest's own page. */
export function BookedFor({ guest, event, receipt, when, timeZone }: {
  guest: { name: string; email: string; phone: string }; event: EventType; receipt: BookingReceipt; when: string; /** The host's. */ timeZone: string
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [])
  const first = firstName(guest.name)
  const wa = waNumber(guest.phone, timeZone)
  const text = nextText(guest.name, event.title, receipt.start, timeZone, manageLinkFor(receipt.id, receipt.cancelToken))
  return (
    <div className="enter py-4 text-center">
      <span className="mx-auto mb-4 grid size-14 place-items-center rounded-full bg-success-tint"><Check className="size-7 text-success" aria-hidden="true" /></span>
      <h1 ref={heading} tabIndex={-1} className="text-3xl wrap-anywhere outline-none">Booked for {first}</h1>
      <p className="mt-2 text-lg">{when}</p>
      <p className="text-[14px] text-muted-foreground">{event.title}, {event.durationMin} min · {event.meeting}</p>
      <p className="mx-auto mt-4 max-w-sm text-[13.5px] wrap-anywhere text-muted-foreground">
        {receipt.invited ? `Google is emailing the invite to ${guest.email.trim()}.` : receipt.inviteLater ? `Google's invite may take a minute. To be sure, tell ${first} yourself.` : `${first} is not told automatically: send a message.`}
      </p>
      <Button variant="action" size="lg" asChild className="mt-5 max-sm:w-full">
        <a href={wa ? whatsAppTo(wa, text) : emailTo(guest.email.trim(), `Your next ${event.title}`, text)} target="_blank" rel="noopener noreferrer" className="text-on-action no-underline">
          {wa ? <MessageCircle className="size-4" aria-hidden="true" /> : <Mail className="size-4" aria-hidden="true" />}{wa ? `Tell ${first} on WhatsApp` : `Email ${first}`}
        </a>
      </Button>
      <p className="mt-2 text-[13px] text-muted-foreground">Opens with a message ready, with their private link to move or cancel. You press Send.</p>
      <p className="mt-5"><Link to="/app/bookings" className="tap text-[14px] font-medium">Back to Bookings</Link></p>
    </div>
  )
}
