import { useState } from 'react'
import { BellRing, Mail, MessageCircle, Phone } from 'lucide-react'
import { PHONE_CALL } from '@core/model.ts'
import { toZoned } from '@core/tz.ts'
import { Button } from '@/components/ui/button'
import { Tip } from '@/components/ui/tip'
import type { HostBooking } from '@/data/store'
import { emailTo, reminderText, waNumber, whatsAppTo } from '@/lib/host-messages'
import { timeFormatter } from '@/lib/format'
import { noteOpened, openedAt } from '@/lib/reminded'
import { cn } from '@/lib/utils'

/** Thumb-sized (40 px) contact buttons. */
const action = 'gap-1 px-2 sm:gap-1.5 sm:px-3 text-[14px] text-ink no-underline [&_svg]:size-3.5'

/** "Opened 10:12", with the day when it wasn't today. */
function openedWords(at: number, timeZone: string) {
  const day = (d: number) => toZoned(new Date(d), timeZone).date
  const on = day(at) === day(Date.now()) ? '' : `${new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone }).format(at)}, `
  return `Opened ${on}${timeFormatter(timeZone).format(at)}`
}

/** Opens the reminder in WhatsApp, or in the host's email app. After that it says when it was opened, never "sent": we can't know. */
export function RemindButton({ b, timeZone, hostName, coming }: { b: HostBooking; timeZone: string; hostName: string; /** Their "Still coming?" link. */ coming?: string }) {
  const [opened, setOpened] = useState(() => openedAt(b))
  const wa = waNumber(b.guestPhone, timeZone)
  if (!wa && !b.guestEmail) return null
  const text = reminderText(b, hostName, timeZone, coming)
  return (
    <span className="inline-flex flex-wrap items-center justify-end">
      <span role="status" className={cn('tabular text-[13px] text-muted-foreground', opened && 'mr-1')}>{opened && openedWords(opened, timeZone)}</span>
      {/* The same link before and after, so the focus stays. */}
      <Tip text={`Opens ${wa ? 'WhatsApp' : 'your email app'} with a message ready. You press Send.`}><Button variant={opened ? 'ghost' : 'secondary'} asChild className={cn(action, !opened && 'border-accent-ink font-semibold')}><a href={wa ? whatsAppTo(wa, text) : emailTo(b.guestEmail, `Reminder: ${b.eventTitle}`, text)} target="_blank" rel="noopener noreferrer" onClick={() => setOpened(noteOpened(b))} aria-label={`${opened ? 'Again: remind' : 'Remind'} ${b.guestName} ${wa ? 'on WhatsApp' : 'by email'}`}>{opened ? 'Again' : <><BellRing aria-hidden="true" />Remind</>}</a></Button></Tip>
    </span>
  )
}

/** Remind, Call, WhatsApp and Email, as far as the guest left the details for them. */
export function BookingContact({ b, timeZone, remindAs, coming }: { b: HostBooking; timeZone: string; remindAs?: string; coming?: string }) {
  const wa = waNumber(b.guestPhone, timeZone)
  return (
    <div className="mt-2.5 flex flex-wrap gap-1.5">
      {remindAs && b.status !== 'cancelled' && <RemindButton b={b} timeZone={timeZone} hostName={remindAs} coming={coming} />}
      {b.meeting === PHONE_CALL && b.guestPhone && (
        // tel: link; the "+" and country code stay in the number: https://www.rfc-editor.org/rfc/rfc3966
        <Button variant="outline" asChild className={action}><a href={`tel:${b.guestPhone.replace(/[^\d+]/g, '')}`} aria-label={`Call ${b.guestName}, ${b.guestPhone}`}><Phone aria-hidden="true" />Call</a></Button>
      )}
      {wa && (
        // WhatsApp click-to-chat: https://faq.whatsapp.com/5913398998672934
        <Button variant="outline" asChild className={action}><a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${b.guestName}, ${b.guestPhone}`}><MessageCircle aria-hidden="true" />WhatsApp</a></Button>
      )}
      {b.guestEmail && <Button variant="outline" asChild className={action}><a href={`mailto:${encodeURIComponent(b.guestEmail)}`} aria-label={`Email ${b.guestName}`}><Mail aria-hidden="true" />Email</a></Button>}
    </div>
  )
}
