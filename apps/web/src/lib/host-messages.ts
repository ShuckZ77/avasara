// Ready-written texts a host sends themselves (WhatsApp or their own email app). Nothing is sent by Avasara.
import { GOOGLE_MEET, PHONE_CALL, usesOwnLink, WHATSAPP_CALL } from '@core/model.ts'
import type { HostBooking } from '@/data/store'
import { tagged } from './source'
import { timeFormatter, zoneLongName } from './format'

const first = (name: string) => name.trim().split(/\s+/)[0]

/** A reminder for one booking. The time is the host's, and says so: we don't know the guest's time zone.
 *  With no link on record (Google Calendar wasn't connected), the host fills one in before sending. */
export function reminderText(b: HostBooking, hostName: string, timeZone: string): string {
  const day = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone }).format(b.start)
  const where = b.meeting === WHATSAPP_CALL ? "I'll call you on WhatsApp."
    : b.meeting === PHONE_CALL ? "I'll call you on this number."
    : b.address ? `Where: ${b.address}`
    : b.joinUrl ?? b.meetUrl ? `Join here: ${b.joinUrl ?? b.meetUrl}`
    : b.meeting === GOOGLE_MEET || usesOwnLink(b.meeting) ? 'Join here: [paste your meeting link]' : ''
  return [`Hi ${first(b.guestName)}, a reminder about our ${b.eventTitle} on ${day} at ${timeFormatter(timeZone).format(b.start)} (${zoneLongName(timeZone, b.start)}).`, where, `See you then!\n${first(hostName)}`].filter(Boolean).join('\n\n')
}

const dayAt = (d: Date, timeZone: string) =>
  `${new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone }).format(d)} at ${timeFormatter(timeZone).format(d)} (${zoneLongName(timeZone, d)})`

/** After the host moved a booking. "[Reason]" is left for the host to fill in or delete before sending. */
export function movedText(b: Pick<HostBooking, 'guestName' | 'eventTitle'>, to: Date, hostName: string, timeZone: string): string {
  return [`Hi ${first(b.guestName)}, I had to move our ${b.eventTitle} to ${dayAt(to, timeZone)}.`, '[Reason, or delete this line]', `Sorry for the change. If the new time doesn't suit you, just reply here.\n${first(hostName)}`].join('\n\n')
}

/** After the host cancelled a booking, with their booking link so the guest can pick another time. */
export function cancelledText(b: Pick<HostBooking, 'guestName' | 'eventTitle' | 'start'>, hostName: string, timeZone: string, link: string): string {
  return [`Hi ${first(b.guestName)}, I'm sorry, I had to cancel our ${b.eventTitle} on ${dayAt(b.start, timeZone)}.`, '[Reason, or delete this line]', `Please pick another time here: ${link}\n${first(hostName)}`].join('\n\n')
}

/** WhatsApp click-to-chat: https://faq.whatsapp.com/5913398998672934 */
export const whatsAppTo = (phone: string, text: string) => `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`
export const emailTo = (to: string, subject: string, body: string) => `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`

/** The host's own link, ready to send to anyone. https://faq.whatsapp.com/5913398998672934 */
export const shareOnWhatsApp = (url: string) => `https://wa.me/?text=${encodeURIComponent(`Book a time with me here: ${tagged(url, 'whatsapp')}`)}`

/** Texts to paste where people already find the host. */
export const shareTexts = (name: string, url: string): { where: string; hint: string; text: string }[] => [
  { where: 'WhatsApp greeting', hint: 'WhatsApp Business: Tools, then Greeting message', text: `Hi! Thanks for your message. To book a time with me, pick any free slot here: ${tagged(url, 'whatsapp')}` },
  { where: 'Instagram or LinkedIn bio', hint: 'Edit profile', text: `Book a time with me: ${tagged(url, 'bio')}` },
  { where: 'Google Maps listing', hint: 'Google Business Profile: Edit profile, then Bookings', text: tagged(url, 'maps') },
  { where: 'Email signature', hint: 'Gmail: Settings, then Signature', text: `${name}\nBook a time: ${tagged(url, 'email')}` },
]
