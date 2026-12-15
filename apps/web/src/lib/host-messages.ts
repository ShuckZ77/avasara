// Ready-written texts a host sends themselves (WhatsApp or their own email app). Nothing is sent by Avasara.
import { GOOGLE_MEET, ONLINE_LINK, PHONE_CALL, WHATSAPP_CALL } from '@core/model.ts'
import type { HostBooking } from '@/data/store'
import { tagged } from './source'
import { timeFormatter, zoneLongName } from './format'

const first = (name: string) => name.trim().split(/\s+/)[0]

/** A reminder for one booking. The time is the host's, and says so: we don't know the guest's time zone. */
export function reminderText(b: HostBooking, hostName: string, timeZone: string): string {
  const day = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone }).format(b.start)
  const where = b.meeting === WHATSAPP_CALL ? "I'll call you on WhatsApp."
    : b.meeting === PHONE_CALL ? "I'll call you on this number."
    : b.meeting === ONLINE_LINK ? 'The link is in your calendar invite.'
    : b.meetUrl ? `Join here: ${b.meetUrl}`
    : b.meeting === GOOGLE_MEET ? 'The Google Meet link is in your calendar invite.' : ''
  return [`Hi ${first(b.guestName)}, a reminder about our ${b.eventTitle} on ${day} at ${timeFormatter(timeZone).format(b.start)} (${zoneLongName(timeZone, b.start)}).`, where, `See you then!\n${first(hostName)}`].filter(Boolean).join('\n\n')
}

/** WhatsApp click-to-chat: https://faq.whatsapp.com/5913398998672934 */
export const whatsAppTo = (phone: string, text: string) => `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`
export const emailTo = (to: string, subject: string, body: string) => `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`

/** Texts to paste where people already find the host. */
export const shareTexts = (name: string, url: string): { where: string; hint: string; text: string }[] => [
  { where: 'WhatsApp greeting', hint: 'WhatsApp Business: Tools, then Greeting message', text: `Hi! Thanks for your message. To book a time with me, pick any free slot here: ${tagged(url, 'whatsapp')}` },
  { where: 'Instagram or LinkedIn bio', hint: 'Edit profile', text: `Book a time with me: ${tagged(url, 'bio')}` },
  { where: 'Email signature', hint: 'Gmail: Settings, then Signature', text: `${name}\nBook a time: ${tagged(url, 'email')}` },
]
