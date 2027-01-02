// Ready-written texts a host sends themselves (WhatsApp or their own email app). Nothing is sent by Avasara.
import { toZoned } from '@core/tz.ts'
import { GOOGLE_MEET, PHONE_CALL, usesOwnLink, WHATSAPP_CALL } from '@core/model.ts'
import type { HostBooking } from '@/data/store'
import { firstName as first } from './first-name'
import { phonePrefix } from './guest-details'
import { tagged } from './source'
import { timeFormatter, zoneLongName } from './format'

/** A reminder for one booking. The time is the host's, and says so: we don't know the guest's time zone.
 *  With no link on record (Google Calendar wasn't connected), the host fills one in before sending.
 *  `coming`: the guest's "Still coming?" link, when there is one. */
export function reminderText(b: HostBooking, hostName: string, timeZone: string, coming?: string): string {
  const day = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone }).format(b.start)
  const where = b.meeting === WHATSAPP_CALL ? "I'll call you on WhatsApp."
    : b.meeting === PHONE_CALL ? "I'll call you on this number."
    : b.address ? `Where: ${b.address}`
    : b.joinUrl ?? b.meetUrl ? `Join here: ${b.joinUrl ?? b.meetUrl}`
    : b.meeting === GOOGLE_MEET || usesOwnLink(b.meeting) ? 'Join here: [paste your meeting link]' : ''
  return [`Hi ${first(b.guestName)}, a reminder about our ${b.eventTitle} on ${day} at ${timeFormatter(timeZone).format(b.start)} (${zoneLongName(timeZone, b.start)}).`, where, coming && `Still coming? Please tap here: ${coming}`, `See you then!\n${first(hostName)}`].filter(Boolean).join('\n\n')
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

/** "Mon 11 Jan" */
export const shortDay = (d: Date, timeZone: string) => new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone }).format(d).replace(',', '')
const sameDay = (b: Pick<HostBooking, 'start'>, now: Date, timeZone: string) => toZoned(b.start, timeZone).date === toZoned(now, timeZone).date

/** The guest didn't come: no blame, and the link to pick another time. */
export function missedText(b: Pick<HostBooking, 'guestName' | 'eventTitle' | 'start'>, timeZone: string, link: string, now = new Date()): string {
  return `Hi ${first(b.guestName)}, we missed each other for our ${b.eventTitle} ${sameDay(b, now, timeZone) ? 'today' : `on ${shortDay(b.start, timeZone)}`}. Pick another time here: ${link}`
}

/** After a meeting. */
export function thanksText(b: Pick<HostBooking, 'guestName' | 'eventTitle' | 'start'>, timeZone: string, link: string, now = new Date()): string {
  return `Thank you for ${sameDay(b, now, timeZone) ? 'today' : `our ${b.eventTitle} on ${shortDay(b.start, timeZone)}`}, ${first(b.guestName)}. To book again: ${link}`
}

/** The host booked the next meeting for them ("Book next"). `link`: the guest's private one. */
export function nextText(guestName: string, eventTitle: string, start: Date, timeZone: string, link: string): string {
  return `Hi ${first(guestName)}, your next ${eventTitle} is on ${shortDay(start, timeZone)}, ${timeFormatter(timeZone).format(start)} (${zoneLongName(timeZone, start)}). To move or cancel: ${link}`
}

/** "Offer times": a few free times and the link. They are not held, and the text says so. */
export function offerText(type: { title: string; durationMin: number }, times: Date[], timeZone: string, link: string): string {
  const one = times.length === 1
  const zones = times.map((t) => zoneLongName(timeZone, t))
  const changes = zones.some((z) => z !== zones[0]) // the clocks change between them
  return [
    `Hi! I'm free for ${type.title} (${type.durationMin} min) at ${one ? 'this time' : 'these times'}:`,
    times.map((t, i) => `- ${shortDay(t, timeZone)}, ${timeFormatter(timeZone).format(t)}${changes ? ` (${zones[i]})` : ''}`).join('\n') + (changes || !times.length ? '' : `\n(${zones[0]})`),
    `Book ${one ? 'it' : 'one'} here: ${link}`,
    `I can't hold ${one ? 'this time' : 'these times'}, so please book soon. The link shows my other free times too.`,
  ].join('\n\n')
}

/** A guest's number for wa.me, which needs the country code and no zeros in front: https://faq.whatsapp.com/5913398998672934
 *  A number without a code is read as Indian when the host is in India, like the form's own "+91". Empty: use email. */
export function waNumber(phone: string | undefined, timeZone: string): string {
  const bare = !/^\s*(\+|00)/.test(phone ?? '')
  const digits = (phone ?? '').replace(/\D/g, '').replace(/^00/, '')
  const indian = (bare ? phonePrefix(timeZone) : digits.startsWith('91')) && /^(?:0|91)*([6-9]\d{9})$/.exec(digits)
  if (indian) return `91${indian[1]}`
  return digits.length >= 8 && !digits.startsWith('0') ? digits : ''
}

/** WhatsApp click-to-chat: https://faq.whatsapp.com/5913398998672934 */
export const whatsAppTo = (number: string, text: string) => `https://wa.me/${number.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`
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
