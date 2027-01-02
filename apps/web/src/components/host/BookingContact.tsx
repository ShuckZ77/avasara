import { BellRing, Mail, MessageCircle, Phone } from 'lucide-react'
import { PHONE_CALL } from '@core/model.ts'
import { Button } from '@/components/ui/button'
import { Tip } from '@/components/ui/tip'
import type { HostBooking } from '@/data/store'
import { emailTo, reminderText, whatsAppTo } from '@/lib/host-messages'
import { cn } from '@/lib/utils'

/** Thumb-sized (40 px) contact buttons. */
const action = 'gap-1 px-2 sm:gap-1.5 sm:px-3 text-[14px] text-ink no-underline [&_svg]:size-3.5'

/** Call, WhatsApp, Remind and Email, as far as the guest left the details for them. */
export function BookingContact({ b, timeZone, remindAs }: { b: HostBooking; timeZone: string; remindAs?: string }) {
  const digits = b.guestPhone?.replace(/\D/g, '') ?? ''
  const onWhatsApp = digits.length >= 8
  const reminder = remindAs && b.status !== 'cancelled' ? reminderText(b, remindAs, timeZone) : ''
  return (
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
  )
}
