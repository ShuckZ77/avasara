import { Mail, MessageCircle } from 'lucide-react'
import type { HostBooking } from '@/data/store'
import { emailTo, whatsAppTo } from '@/lib/host-messages'

/** Ready-written message to the guest (WhatsApp when we have their number, else their email). The host presses Send. */
export function TellGuest({ b, text, subject }: { b: HostBooking; text: string; subject: string }) {
  const digits = b.guestPhone?.replace(/\D/g, '') ?? ''
  const wa = digits.length >= 8
  return (
    <p className="mt-3 text-[14px]">
      <a href={wa ? whatsAppTo(digits, text) : emailTo(b.guestEmail, subject, text)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium">
        {wa ? <MessageCircle className="size-4" aria-hidden="true" /> : <Mail className="size-4" aria-hidden="true" />}Tell {b.guestName.split(' ')[0]} {wa ? 'on WhatsApp' : 'by email'}
      </a>
      <span className="text-muted-foreground"> · opens with a message ready, with a line for your reason. You press Send.</span>
    </p>
  )
}
