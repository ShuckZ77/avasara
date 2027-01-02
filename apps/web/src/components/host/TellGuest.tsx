import { Mail, MessageCircle } from 'lucide-react'
import type { HostBooking } from '@/data/store'
import { firstName } from '@/lib/first-name'
import { emailTo, waNumber, whatsAppTo } from '@/lib/host-messages'

/** Ready-written message to the guest (WhatsApp when we have their number, else their email). The host presses Send.
 *  `label`: other words for the link, for a text with no line for a reason. */
export function TellGuest({ b, timeZone, text, subject, label }: { b: HostBooking; /** The host's. */ timeZone: string; text: string; subject: string; label?: string }) {
  const wa = waNumber(b.guestPhone, timeZone)
  return (
    <p className="mt-3 text-[14px]">
      <a href={wa ? whatsAppTo(wa, text) : emailTo(b.guestEmail, subject, text)} target="_blank" rel="noopener noreferrer" className="tap inline-flex items-center gap-1 font-medium">
        {wa ? <MessageCircle className="size-4 shrink-0" aria-hidden="true" /> : <Mail className="size-4 shrink-0" aria-hidden="true" />}{label ?? `Tell ${firstName(b.guestName)} ${wa ? 'on WhatsApp' : 'by email'}`}
      </a>
      <span className="text-muted-foreground"> · opens {label && (wa ? 'WhatsApp ' : 'your email app ')}with a message ready{!label && ', with a line for your reason'}. You press Send.</span>
    </p>
  )
}
