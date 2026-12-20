// Emails Avasara sends the HOST about their own bookings, from the host's own Gmail to that same address
// (plans/booking-emails-plan.md). Guests get Google's calendar invite instead, so nothing here goes to a guest.
// Pure text building, so it is tested without Google.
import type { SheetBooking } from './sheet-row.ts'

export type HostMailEvent =
  | { kind: 'new' | 'moved' | 'cancelled'; b: SheetBooking }
  | { kind: 'calendar-broken' }

const first = (name: string) => name.trim().split(/\s+/)[0]
const when = (iso: string, timeZone: string, long = false) => {
  const d = new Date(iso)
  const day = new Intl.DateTimeFormat('en-GB', long ? { weekday: 'long', day: 'numeric', month: 'long', timeZone } : { weekday: 'short', day: 'numeric', month: 'short', timeZone }).format(d)
  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(d)
  const zone = new Intl.DateTimeFormat('en-GB', { timeZone, timeZoneName: 'long' }).formatToParts(d).find((p) => p.type === 'timeZoneName')?.value ?? timeZone
  return long ? `${day}, ${time} (${zone})` : `${day}, ${time}`
}
const FOOTER = 'You get these emails because you turned on booking emails in Avasara. Turn them off on Home.'

/** Subject and plain text for one event. `site`: our public address, for links back into the app. */
export function hostMail(e: HostMailEvent, site: string): { subject: string; text: string } {
  if (e.kind === 'calendar-broken') {
    return {
      subject: 'Avasara: your Google Calendar connection stopped',
      text: [
        'Google says Avasara can no longer see your calendar. Access was removed, or it expired.',
        'Until you reconnect, guests can still book, but Avasara cannot see when you are busy, so they may pick times that clash with your meetings. 48 hours after it stopped, booking pauses until you reconnect.',
        `Reconnect in one tap: ${site}/app`,
        FOOTER,
      ].join('\n\n'),
    }
  }
  const { b } = e
  const guest = b.guestName
  const digits = b.guestPhone?.replace(/\D/g, '') ?? ''
  const lines = [
    e.kind === 'new' ? `${guest} booked ${b.meeting}.` : e.kind === 'moved' ? `${guest}'s ${b.meeting} moved to a new time.` : `${guest} cancelled ${b.meeting}. The time is free again.`,
    `When: ${when(b.start, b.timeZone, true)}`,
    `Guest: ${[guest, b.guestEmail, b.guestPhone].filter(Boolean).join(' · ')}`,
    b.notes && e.kind !== 'cancelled' ? `Their note: ${b.notes}` : '',
    b.meetUrl && e.kind !== 'cancelled' ? `Join: ${b.meetUrl}` : '',
    `Your bookings: ${site}/app/bookings`,
    // WhatsApp click-to-chat: https://faq.whatsapp.com/5913398998672934
    digits.length >= 8 && e.kind !== 'cancelled' ? `Message ${first(guest)} on WhatsApp: https://wa.me/${digits}` : '',
    FOOTER,
  ]
  const head = e.kind === 'new' ? 'New booking' : e.kind === 'moved' ? 'Moved' : 'Cancelled'
  return { subject: `${head}: ${guest}, ${when(b.start, b.timeZone)}`, text: lines.filter(Boolean).join('\n\n') }
}

const b64 = (bytes: Uint8Array) => { let s = ''; for (const x of bytes) s += String.fromCharCode(x); return btoa(s) }
const utf8 = (s: string) => new TextEncoder().encode(s)

/** One plain-text email in the form Gmail's send call takes: RFC 2822, then base64url ("raw").
 *  Subject and body are UTF-8 (names in any script). The address can't carry a line break, so no header can be added.
 *  https://developers.google.com/workspace/gmail/api/guides/sending */
export function mimeRaw(to: string, subject: string, text: string): string {
  if (!/^[^\s<>@]+@[^\s<>@]+$/.test(to)) throw new Error('bad address')
  const body = b64(utf8(text.replace(/\r?\n/g, '\r\n'))).replace(/.{76}/g, '$&\r\n')
  const message = [
    `To: ${to}`,
    `Subject: =?UTF-8?B?${b64(utf8(subject.replace(/[\r\n]+/g, ' ')))}?=`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    body,
  ].join('\r\n')
  return b64(utf8(message)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
