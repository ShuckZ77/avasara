import { CalendarPlus, Heart } from 'lucide-react'
import { Link } from 'react-router-dom'
import { TellGuest } from '@/components/host/TellGuest'
import { Button } from '@/components/ui/button'
import { Tip } from '@/components/ui/tip'
import type { HostBooking } from '@/data/store'
import { useHostArea } from '@/hooks/useHostArea'
import { bookFor } from '@/lib/book-next'
import { firstName } from '@/lib/first-name'
import { emailTo, missedText, thanksText, waNumber, whatsAppTo } from '@/lib/host-messages'
import { linkFor } from '@/lib/links'

/** After a meeting: book the next one for the same person, or open a thank-you with the booking link. */
export function AfterMeeting({ b }: { b: HostBooking }) {
  const { profile, eventTypes } = useHostArea().host
  const next = bookFor(b, eventTypes)
  const wa = waNumber(b.guestPhone, profile.timeZone)
  const text = thanksText(b, profile.timeZone, linkFor(profile.handle))
  const thank = b.attended !== false && (wa || b.guestEmail)
  if (!next && !thank) return null
  return (
    <div className="order-4 col-span-2 -mx-3 -mb-1.5 flex flex-wrap items-start gap-0.5 lg:order-3 lg:col-span-1 lg:mx-0 lg:-my-1.5">
      {next && (
        <Tip text="Pick a time for them. Their details are filled in."><Button variant="ghost" asChild>
          <Link to={`/u/${profile.handle}`} state={{ bookFor: next }} aria-label={`Book the next meeting with ${b.guestName}`} className="text-ink no-underline"><CalendarPlus className="size-4" aria-hidden="true" />Book next</Link>
        </Button></Tip>
      )}
      {thank && (
        <Tip text={`Opens ${wa ? 'WhatsApp' : 'your email app'} with a message ready. You press Send.`}><Button variant="ghost" asChild>
          <a href={wa ? whatsAppTo(wa, text) : emailTo(b.guestEmail, `Thank you: ${b.eventTitle}`, text)} target="_blank" rel="noopener noreferrer" aria-label={`Say thank you to ${b.guestName} ${wa ? 'on WhatsApp' : 'by email'}`} className="text-ink no-underline"><Heart className="size-4" aria-hidden="true" />Say thank you</a>
        </Button></Tip>
      )}
    </div>
  )
}

/** After "Didn't come". */
export function InviteAgain({ b }: { b: HostBooking }) {
  const { profile } = useHostArea().host
  return <TellGuest b={b} timeZone={profile.timeZone} text={missedText(b, profile.timeZone, linkFor(profile.handle))} subject={`Another time for ${b.eventTitle}`} label={`Invite ${firstName(b.guestName)} to pick another time`} />
}
