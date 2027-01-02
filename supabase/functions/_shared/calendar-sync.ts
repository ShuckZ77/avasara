// Keeps the host's Google Calendar in step with the saved booking: one rule for booking, moving and cancelling, and the
// same rule again in the background when Google failed. The booking is always saved first and is the truth.
import type { BookingRecord, Calendars, Db, HostCalendar, MeetingDetails } from './booking-api.ts'
import { hoursBefore } from './core/changes.ts'
import { fillNote } from './core/invite.ts'
import { answersText, plainText } from './core/questions.ts'
import { hostCalls, IN_PERSON, usesOwnLink, wantsMeet, WHATSAPP_CALL } from './core/model.ts'
import { EVENT_IDS, eventIdFor, GoogleNotFound, type NewEvent } from './google.ts'

/** A new event without its times: those always come from the booking as it is saved at that moment. */
export type Invite = Omit<NewEvent, 'start' | 'end' | 'hostEmail' | 'reminders'>
type InviteFor = (b: BookingRecord) => Promise<Invite>
type Store = Pick<Db, 'bookingById' | 'updateBooking'>

const firstName = (name: string) => name.trim().split(/\s+/)[0]
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
/** Calendar invite title, read by both people: "Intro call: Anita Rao and Rahul Verma" (owner's choice, 30 Dec 2026). */
export const inviteTitle = (meeting: string, host: string, guest: string) => `${meeting}: ${host.trim()} and ${guest.trim()}`

/** Google documents no limit for an invite's text, so what a guest can make long is cut; the host reads all of it in Avasara. */
const INVITE_ANSWERS_MAX = 3000
function inviteAnswers(b: BookingRecord): string {
  const text = answersText(b.answers)
  return text.length > INVITE_ANSWERS_MAX ? `${plainText(text.slice(0, INVITE_ANSWERS_MAX))}… (the rest is in Avasara)` : text
}

/** `link`: the guest's private page. Only known while the guest's own request runs (the token isn't stored), so an event
 *  made again by a signed-in move (the host's, or "I'm attending") goes without that line. The guest's first link still works. */
export function inviteFor(b: BookingRecord, type: { title: string; meeting: string }, host: string, details: MeetingDetails | null, link?: string): Invite {
  const { guest_name: name, guest_phone: phone, notes } = b
  const byPhone = hostCalls(type.meeting)
  const joinUrl = usesOwnLink(type.meeting) ? details?.join_link : null
  const address = type.meeting === IN_PERSON ? details?.address : null
  return {
    bookingId: b.id, summary: inviteTitle(type.title, host, name), guestEmail: b.guest_email, guestName: name, meet: wantsMeet(type.meeting),
    ...(joinUrl || address ? { location: joinUrl || address! } : {}),
    // HTML, which Google Calendar shows in the event and its emails (https://developers.google.com/calendar/api/v3/reference/events#description).
    // Every word a person typed is escaped; only our own links are links.
    description: [
      details?.invite_note ? esc(fillNote(details.invite_note, { guest: name, host, meeting: type.title })).replace(/\n/g, '<br>') : '',
      joinUrl ? `Join: <a href="${esc(joinUrl)}">${esc(joinUrl)}</a>` : '',
      address ? esc(`Where: ${address}`).replace(/\n/g, '<br>') : '',
      byPhone ? esc(`${host} will call ${name} ${type.meeting === WHATSAPP_CALL ? 'on WhatsApp, ' : 'on '}${phone}.`) : '',
      // The guest's private link (token after the '#'), so the invite email itself lets them reschedule or cancel. First,
      // because it is what a guest looks for in the invite; then the guest's details under their own labels.
      // The limit in hours, never a date: moving the event does not rewrite its text.
      link ? `Need to change it? <a href="${esc(link)}">Reschedule or cancel</a>${b.change_notice_min ? ` up to ${hoursBefore(b.change_notice_min)}.` : ''}` : '',
      [notes ? esc(`${firstName(name)}'s notes: ${notes}`).replace(/\n/g, '<br>') : '', esc(inviteAnswers(b)).replace(/\n/g, '<br>'), phone && !byPhone ? esc(`${firstName(name)}'s phone: ${phone}`) : ''].filter(Boolean).join('<br>'),
      'Booked with Avasara, a free booking link.',
    ].filter(Boolean).join('<br><br>'),
  }
}

const isOff = (b: BookingRecord) => b.status === 'cancelled' || b.status === 'failed'
/** Nothing Google needs to know differs. Times compared as moments: the database writes them differently from us. */
const same = (a: BookingRecord, b: BookingRecord) => isOff(a) === isOff(b) && (isOff(a)
  || (Date.parse(a.start_utc) === Date.parse(b.start_utc) && Date.parse(a.end_utc) === Date.parse(b.end_utc)))

/** Removes the booking's event. When the saved one is already gone (or none was saved), an attempt that timed out may have
 *  made one we never heard about: its possible ids are known, so those are removed too. */
export async function removeEvent(b: BookingRecord, cal: HostCalendar): Promise<void> {
  if (b.google_event_id && await cal.cancel(b.google_event_id, b.google_calendar_id ?? null) !== 'gone') return
  for (let n = 0; n < EVENT_IDS; n++) if (await cal.cancel(eventIdFor(b.id, n)) !== 'gone') return
}

/** Makes Google match the booking as given. Returns it with its event; throws when Google did not accept. */
async function matchGoogle(b: BookingRecord, cal: HostCalendar, db: Store, invite: InviteFor): Promise<BookingRecord> {
  if (isOff(b)) { await removeEvent(b, cal); return b }
  const start = new Date(b.start_utc), end = new Date(b.end_utc)
  if (b.google_event_id) {
    try { await cal.move(b.google_event_id, start, end, b.google_calendar_id); return b } catch (e) {
      if (!(e instanceof GoogleNotFound)) throw e
      // Gone: the host deleted it (make it again), or a cancel just did (then don't: the guest would get a new invite).
      const now = await db.bookingById(b.id)
      if (now && !same(now, b)) return b // the caller sees the same difference and starts over
    }
  }
  const made = await cal.create({ ...await invite(b), start, end })
  const event = { google_event_id: made.id, meet_url: made.meetUrl, google_calendar_id: made.calendarId ?? null }
  await db.updateBooking(b.id, event)
  return { ...b, ...event }
}

/** matchGoogle, and again while the booking was changed by someone else in the meantime. Two requests can reach Google in
 *  the wrong order; whoever finishes last sees the newest booking, so Google always ends up right. */
async function settle(b: BookingRecord, cal: HostCalendar, db: Store, invite: InviteFor): Promise<BookingRecord> {
  for (let tries = 0; tries < 5; tries++) {
    const done = await matchGoogle(b, cal, db, invite)
    const now = await db.bookingById(b.id)
    if (!now || same(now, b)) return done
    b = now
  }
  throw new Error('booking keeps changing')
}

/** Tells Google about a saved change. Null: Google has not accepted it, so nobody was emailed. Then it is tried again in
 *  the background, from the booking as saved by then. `cal`: null = not connected (nothing to do); undefined = Google
 *  couldn't be reached. */
export async function tellGoogle(what: string, b: BookingRecord, cal: HostCalendar | null | undefined, calendars: Calendars, db: Store, invite: InviteFor, log: (line: Record<string, unknown>) => void): Promise<BookingRecord | null> {
  if (cal === null) return null
  if (cal) {
    try { return await settle(b, cal, db, invite) } catch (e) { log({ calendar: what, failed: e instanceof Error ? e.name : 'error' }) }
  }
  calendars.later?.(what, async () => {
    const now = await db.bookingById(b.id)
    if (!now) return
    const again = await calendars.forHost(now.host_id)
    if (again) await settle(now, again, db, invite) // else disconnected, or marked broken: My Home asks the host to reconnect
  })
  return null
}
