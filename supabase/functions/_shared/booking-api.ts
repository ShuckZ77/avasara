// Guest booking API: the logic behind the `slots`, `book` and `manage` server functions.
// Pure TypeScript with Web APIs only (crypto, Date), so it runs in Deno (Supabase) and in Vitest (Node).
// The database sits behind the `Db` interface; _shared/db.ts implements it with the service role.
// Rules: validate everything from the browser, re-check every time with the SAME scheduling code as the app
// (core/scheduling.ts), store only the SHA-256 of the guest's link token, never log personal data.
import { AvasaraError, hostCalls, ONLINE_LINK, wantsMeet, WHATSAPP_CALL } from './core/model.ts'
import type { BookingRow, EventTypeRow, ProfileRow } from './core/rows.ts'
import { freeStarts, recheck, schedulingContext, type HostData } from './core/scheduling.ts'
import type { TimeRange } from './core/types.ts'
import { fillNote } from './core/invite.ts'
import { PAUSE_AFTER_BROKEN_MS } from './core/limits.ts'
import { noGuard, type Guard } from './guard.ts'
import type { SheetBooking } from './sheet-row.ts'

/** A stored booking, as the server reads it. */
export type BookingRecord = BookingRow & { meet_url: string | null }

/** The host's Google Calendar, when connected and healthy (see calendar-access in db.ts). */
export interface HostCalendar {
  busy(from: Date, to: Date): Promise<TimeRange[]>
  /** `calendarId`: where the event went (the Avasara calendar), or null for the host's main calendar. */
  create(e: { requestId: string; summary: string; description: string; start: Date; end: Date; guestEmail: string; guestName: string; meet: boolean; location?: string }): Promise<{ id: string; meetUrl: string | null; calendarId?: string | null }>
  /** `calendarId`: the calendar the event is in, as stored with the booking (null = main calendar). */
  move(eventId: string, start: Date, end: Date, calendarId?: string | null): Promise<void>
  cancel(eventId: string, calendarId?: string | null): Promise<void>
}
/** Null when the host hasn't connected Google (or must reconnect): booking then works without the calendar. */
export interface Calendars {
  forHost(hostId: string): Promise<HostCalendar | null>
  /** When the host's Google connection was marked broken (revoked or expired); null when healthy or never connected. */
  brokenSince?(hostId: string): Promise<Date | null>
}
const noCalendars: Calendars = { forHost: async () => null }

/** The host's "Avasara bookings" sheet, when they turned it on. */
export interface SheetSink {
  /** `isNew`: just booked, so it can't be in the sheet yet (saves looking for it). */
  upsert(b: SheetBooking, isNew?: boolean): Promise<void>
  setStatus(bookingId: string, status: string): Promise<void>
  setNote?(bookingId: string, note: string): Promise<void>
}
export interface Sheets {
  forHost(hostId: string): Promise<SheetSink | null>
  /** Tells the host about a booking a guest (or the host's own program) made, moved or cancelled. Unused since booking
   *  emails were removed (30 Dec 2026); kept for phone/browser notifications (PM plans/host-notifications-plan.md).
   *  Runs after the answer, never blocks it. Absent for the host's own changes in the app. */
  notify?(hostId: string, kind: 'new' | 'moved' | 'cancelled', b: SheetBooking): Promise<void>
}
const noSheets: Sheets = { forHost: async () => null }
type Log = (line: Record<string, unknown>) => void
const noLog: Log = () => {}

/** Google trouble never blocks a booking: we log it and carry on without the calendar for this request. */
async function soft<T>(what: string, log: Log, f: () => Promise<T>, fallback: T): Promise<T> {
  try { return await f() } catch (e) { log({ calendar: what, failed: e instanceof Error ? e.name : 'error' }); return fallback }
}

/** Broken for 48 hours or more: guests see no times and can't book or move until the host reconnects.
 *  If the check itself fails, booking stays open (a database hiccup must not close every page). */
export async function isPaused(calendars: Calendars, hostId: string, now: Date, log: Log): Promise<boolean> {
  const since = calendars.brokenSince ? await soft('paused', log, () => calendars.brokenSince!(hostId), null) : null
  return !!since && now.getTime() - since.getTime() >= PAUSE_AFTER_BROKEN_MS
}

export interface Db {
  /** Host by link name with ALL meeting types, hours, days off, and active bookings ending after `since`. */
  hostByHandle(handle: string, since: Date): Promise<HostData | null>
  hostById(id: string, since: Date): Promise<HostData | null>
  bookingById(id: string): Promise<BookingRecord | null>
  /** The host's own link and invite words for one meeting type; null when they set neither. */
  meetingDetails?(eventTypeId: string): Promise<MeetingDetails | null>
  /** Throws { code: '23P01' } when the time overlaps (the database's double-booking guard). */
  insertBooking(row: Omit<BookingRecord, 'created_at' | 'google_event_id' | 'meet_url'>): Promise<void>
  updateBooking(id: string, patch: Partial<Pick<BookingRecord, 'start_utc' | 'end_utc' | 'status' | 'google_event_id' | 'meet_url' | 'google_calendar_id'>>): Promise<void>
}

export interface MeetingDetails { join_link: string | null; invite_note: string | null }

export interface Clock {
  now(): Date
  /** Our public address, for the guest's private link inside the calendar invite. */
  site?: string
}

/** What the guest's Manage page shows (same shape as the app's GuestBooking, with ISO times). */
export interface GuestView {
  id: string; hostName: string; hostHandle: string; hostTimeZone: string; hostPlace?: string
  eventSlug: string; eventTitle: string; durationMin: number; meeting: string
  start: string; end: string; status: 'pending' | 'confirmed' | 'cancelled'
  meetUrl?: string
  /** The host's own meeting link, for people who booked. */
  joinUrl?: string
  /** The host's words about this meeting. */
  description?: string
  /** Google has the event, so it also emailed the guest an invite. */
  invited?: boolean
}

const MESSAGES: Record<string, string> = {
  'AVA-2001': "This booking link doesn't exist.",
  'AVA-2002': "This meeting type isn't available.",
  'AVA-2005': 'Check the details and try again.',
  'AVA-3001': 'Someone just took that time. Pick another.',
  'AVA-3005': "That time can't be booked anymore.",
  'AVA-3006': "This booking link isn't valid. Check the link in your confirmation.",
  'AVA-3007': 'This booking was cancelled.',
  'AVA-3009': "Booking is paused for now: the host's calendar needs reconnecting. Please try again later.",
}
const fail = (code: string): never => { throw new AvasaraError(code, MESSAGES[code] ?? 'Something went wrong. Try again.') }

// ---------------- input checks (same limits as the SQL CHECK constraints) ----------------
type Body = Record<string, unknown>
const asBody = (b: unknown): Body => (b && typeof b === 'object' && !Array.isArray(b) ? (b as Body) : fail('AVA-2005'))
function str(b: Body, key: string, re: RegExp, opts: { optional?: boolean; max?: number } = {}): string | undefined {
  const v = b[key]
  if (v === undefined || v === null || v === '') return opts.optional ? undefined : fail('AVA-2005')
  if (typeof v !== 'string' || v.length > (opts.max ?? 200) || !re.test(v)) return fail('AVA-2005')
  return v
}
function time(b: Body, key: string): Date {
  const v = str(b, key, /^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:\d{2})$/, { max: 40 })!
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? fail('AVA-2005') : d
}
const HANDLE = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/
const SLUG = /^[a-z0-9][a-z0-9-]{0,59}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const TOKEN = /^[0-9a-f]{32}$/
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/
const PHONE = /^\+?[0-9 ()-]{7,20}$/
const SOURCE = /^[a-z0-9_-]{1,20}$/
const ANY = /^[\s\S]*$/

const DAY = 86_400_000
/** Bookings that ended more than a day ago can't affect free times. */
const sinceFor = (now: Date) => new Date(now.getTime() - DAY)

// ---------------- crypto helpers ----------------
const hex = (bytes: Uint8Array) => Array.from(bytes, (x) => x.toString(16).padStart(2, '0')).join('')
async function sha256(text: string) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))))
}
/** Compares two hex strings in constant time (no early exit that leaks how many characters matched). */
function sameHex(a: string, b: string) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

const dbCode = (e: unknown) => (e && typeof e === 'object' && 'code' in e ? String((e as { code: unknown }).code) : '')

// ---------------- the three endpoints ----------------

/** POST slots { handle, eventSlug, from, to } -> { slots: ISO[] }. Times only; never who booked. */
export async function slots(input: unknown, db: Db, clock: Clock, calendars: Calendars = noCalendars, log: Log = noLog, guard: Guard = noGuard): Promise<{ slots: string[]; paused?: true }> {
  const b = asBody(input)
  const handle = str(b, 'handle', HANDLE, { max: 30 })!
  const eventSlug = str(b, 'eventSlug', SLUG, { max: 60 })!
  const from = time(b, 'from')
  const to = time(b, 'to')
  if (to <= from || to.getTime() - from.getTime() > 10 * DAY) fail('AVA-2005') // one week view at a time
  const now = clock.now()
  // Side by side, so the limit adds no waiting time; Google is asked only after both are fine.
  const [found] = await Promise.all([db.hostByHandle(handle, sinceFor(now)), guard.visitor('slots')])
  const host = found ?? fail('AVA-2001')
  const ctx = schedulingContext(host, eventSlug)
  if (await isPaused(calendars, ctx.profile.id, now, log)) return { slots: [], paused: true }
  // The host's real busy times (titles never leave Google); Google trouble shows times without them.
  const cal = await soft('connect', log, () => calendars.forHost(ctx.profile.id), null)
  const busy = cal ? await soft('busy', log, () => cal.busy(from, to), []) : []
  return { slots: freeStarts(ctx, from, to, now, busy).map((d) => d.toISOString()) }
}

/** What a guest's first view needs, in one answer. Same public columns as the public_profiles view. */
export interface PageView {
  profile: Pick<ProfileRow, 'id' | 'handle' | 'name' | 'headline' | 'place' | 'time_zone'>
  eventTypes: EventTypeRow[]
  /** Free start times in [from, to) per meeting type (the first few types; others are asked for when picked). */
  free: Record<string, string[]>
  /** Booking is paused: the host's Google connection has been broken for 48 hours. */
  paused?: true
}
const PAGE_TYPES = 5

/** POST slots { action: 'page', handle, from, to } -> profile + active meeting types + first free times.
 *  One call instead of three in a row: each trip from a phone in India to the server costs time. */
export async function page(input: unknown, db: Db, clock: Clock, calendars: Calendars = noCalendars, log: Log = noLog, guard: Guard = noGuard): Promise<PageView> {
  const b = asBody(input)
  const handle = str(b, 'handle', HANDLE, { max: 30 })!
  const from = time(b, 'from')
  const to = time(b, 'to')
  if (to <= from || to.getTime() - from.getTime() > 10 * DAY) fail('AVA-2005')
  const now = clock.now()
  const [found] = await Promise.all([db.hostByHandle(handle, sinceFor(now)), guard.visitor('slots')])
  const host = found ?? fail('AVA-2001')
  const { id, name, headline, place, time_zone } = host.profile
  const eventTypes = host.eventTypes.filter((e) => e.active).sort((a, z) => a.created_at.localeCompare(z.created_at))
  const shown = { id, handle: host.profile.handle, name, headline, place, time_zone }
  if (eventTypes.length && await isPaused(calendars, id, now, log)) return { profile: shown, eventTypes, free: {}, paused: true }
  const cal = eventTypes.length ? await soft('connect', log, () => calendars.forHost(id), null) : null
  const busy = cal ? await soft('busy', log, () => cal.busy(from, to), []) : []
  const free = Object.fromEntries(eventTypes.slice(0, PAGE_TYPES).map((e) =>
    [e.slug, freeStarts(schedulingContext(host, e.slug), from, to, now, busy).map((d) => d.toISOString())]))
  return { profile: shown, eventTypes, free }
}

/** The `slots` function: a guest's first view (action "page") or one meeting type's free times. */
export const slotsOrPage = (input: unknown, ...rest: [Db, Clock, Calendars?, Log?, Guard?]): Promise<PageView | { slots: string[]; paused?: true }> =>
  ((input as Body | null)?.action === 'page' ? page(input, ...rest) : slots(input, ...rest))

/** POST book { handle, eventSlug, start, guest: { name, email, phone?, notes? }, source?, botToken? } -> receipt with the private token. */
const firstName = (name: string) => name.trim().split(/\s+/)[0]
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
/** Calendar invite title, read by both people: "Intro call: Anita Rao and Rahul Verma" (owner's choice, 30 Dec 2026). */
export const inviteTitle = (meeting: string, host: string, guest: string) => `${meeting}: ${host.trim()} and ${guest.trim()}`

export async function book(input: unknown, db: Db, clock: Clock, calendars: Calendars = noCalendars, log: Log = noLog, sheets: Sheets = noSheets, guard: Guard = noGuard): Promise<{ id: string; start: string; end: string; token: string; meetUrl: string | null; joinUrl: string | null; invited: boolean }> {
  const b = asBody(input)
  const handle = str(b, 'handle', HANDLE, { max: 30 })!
  const eventSlug = str(b, 'eventSlug', SLUG, { max: 60 })!
  const start = time(b, 'start')
  const g = asBody(b.guest)
  const name = (str(g, 'name', ANY, { max: 80 }) ?? '').trim()
  const email = (str(g, 'email', ANY, { max: 254 }) ?? '').trim()
  const phone = str(g, 'phone', PHONE, { optional: true, max: 20 })
  const notes = str(g, 'notes', ANY, { optional: true, max: 1000 })?.trim()
  const source = str(b, 'source', SOURCE, { optional: true, max: 20 })
  const botToken = str(b, 'botToken', ANY, { optional: true, max: 2048 })
  if (name.length < 2 || !EMAIL.test(email)) fail('AVA-2005')

  const now = clock.now()
  const [found] = await Promise.all([db.hostByHandle(handle, sinceFor(now)), guard.visitor('book', botToken)])
  const host = found ?? fail('AVA-2001')
  const ctx = schedulingContext(host, eventSlug)
  const byPhone = hostCalls(ctx.eventType.meeting)
  if (byPhone && !phone) fail('AVA-2005') // the host calls the guest, so a number is needed
  if (await isPaused(calendars, ctx.profile.id, now, log)) fail('AVA-3009')
  const [cal, details] = await Promise.all([
    soft('connect', log, () => calendars.forHost(ctx.profile.id), null),
    soft('details', log, async () => (await db.meetingDetails?.(ctx.eventType.id)) ?? null, null),
  ])
  const joinUrl = ctx.eventType.meeting === ONLINE_LINK ? details?.join_link ?? null : null
  const DAY_MS = 86_400_000
  const busy = cal ? await soft('busy', log, () => cal.busy(new Date(start.getTime() - DAY_MS), new Date(start.getTime() + DAY_MS)), []) : []
  const check = recheck(ctx, start, now, busy)
  if (!check.ok) return fail(check.code)
  // Counted only for a time that can really be booked, so failed tries don't use up the guest's or the host's limit.
  await guard.booking(ctx.profile.id, email)

  const token = hex(crypto.getRandomValues(new Uint8Array(16))) // 128 bits; only its hash is stored
  const id = crypto.randomUUID()
  try {
    await db.insertBooking({
      id, host_id: ctx.profile.id, event_type_id: ctx.eventType.id, guest_name: name, guest_email: email,
      guest_phone: phone ?? null, notes: notes || null, start_utc: start.toISOString(), end_utc: check.end.toISOString(),
      status: 'confirmed', source: source ?? null, manage_token_hash: await sha256(token),
    })
  } catch (e) {
    if (dbCode(e) === '23P01') fail('AVA-3001') // someone else took it between the check and the insert
    throw e
  }
  // The event in the host's calendar, with a Meet link; Google emails the guest the invite.
  let meetUrl: string | null = null
  let invited = false // Google accepted the event, so it emails the guest
  if (cal) {
    const created = await soft('create', log, () => cal.create({
      requestId: id, summary: inviteTitle(ctx.eventType.title, ctx.profile.name, name), start, end: check.end, guestEmail: email, guestName: name, meet: wantsMeet(ctx.eventType.meeting),
      ...(joinUrl ? { location: joinUrl } : {}),
      // HTML, which Google Calendar shows in the event and its emails (https://developers.google.com/calendar/api/v3/reference/events#description).
      // Every word a person typed is escaped; only our own links are links.
      description: [
        details?.invite_note ? esc(fillNote(details.invite_note, { guest: name, host: ctx.profile.name, meeting: ctx.eventType.title })).replace(/\n/g, '<br>') : '',
        joinUrl ? `Join: <a href="${esc(joinUrl)}">${esc(joinUrl)}</a>` : '',
        byPhone ? esc(`${ctx.profile.name} will call ${name} ${ctx.eventType.meeting === WHATSAPP_CALL ? 'on WhatsApp, ' : 'on '}${phone}.`) : '',
        // The guest's private link (token after the '#'), so the invite email itself lets them reschedule or cancel. First,
        // because it is what a guest looks for in the invite; then the guest's details under their own labels.
        clock.site ? `Need to change it? <a href="${esc(`${clock.site}/b/${id}#${token}`)}">Reschedule or cancel</a>` : '',
        [notes ? esc(`${firstName(name)}'s notes: ${notes}`).replace(/\n/g, '<br>') : '', phone && !byPhone ? esc(`${firstName(name)}'s phone: ${phone}`) : ''].filter(Boolean).join('<br>'),
        'Booked with Avasara, a free booking link.',
      ].filter(Boolean).join('<br><br>'),
    }), null)
    if (created) {
      meetUrl = created.meetUrl
      invited = true
      await soft('save-event', log, () => db.updateBooking(id, { google_event_id: created.id, meet_url: created.meetUrl, ...(created.calendarId ? { google_calendar_id: created.calendarId } : {}) }), undefined)
    }
  }
  // The host's sheet mirror (if on): one row per booking. And the email to the host (if on).
  const row: SheetBooking = {
    id, status: 'confirmed', start: start.toISOString(), end: check.end.toISOString(), timeZone: ctx.profile.timeZone, meeting: ctx.eventType.title,
    guestName: name, guestEmail: email, guestPhone: phone ?? null, notes: notes || null, meetUrl: meetUrl ?? joinUrl, source: source ?? null,
    createdAt: now.toISOString(), updatedAt: now.toISOString(),
  }
  const sheet = await soft('sheet-connect', log, () => sheets.forHost(ctx.profile.id), null)
  if (sheet) await soft('sheet', log, () => sheet.upsert(row, true), undefined)
  if (sheets.notify) await soft('mail', log, () => sheets.notify!(ctx.profile.id, 'new', row), undefined)
  return { id, start: start.toISOString(), end: check.end.toISOString(), token, meetUrl, joinUrl, invited }
}

/** POST manage { action: get | cancel | reschedule, id, token, start? } -> the guest's view of the booking. */
export async function manage(input: unknown, db: Db, clock: Clock, calendars: Calendars = noCalendars, log: Log = noLog, sheets: Sheets = noSheets, guard: Guard = noGuard): Promise<GuestView> {
  const b = asBody(input)
  const action = str(b, 'action', /^(get|cancel|reschedule)$/, { max: 12 })!
  const id = str(b, 'id', UUID, { max: 36 })!
  const token = str(b, 'token', TOKEN, { max: 32 })!
  const [booking] = await Promise.all([db.bookingById(id), guard.visitor('manage')])
  // Same answer for "no such booking" and "wrong token", so the link can't be probed.
  const hash = await sha256(token)
  if (!booking || !booking.manage_token_hash || !sameHex(hash, booking.manage_token_hash)) fail('AVA-3006')

  return changeBooking(action as 'get' | 'cancel' | 'reschedule', booking!, () => time(b, 'start'), db, clock, calendars, log, sheets, guard)
}

/** Reads, cancels or moves a booking the caller has ALREADY proven to own (the guest by their link, the host by their
 *  API key). One path for both, so the rules, Google and the sheet always behave the same. */
export async function changeBooking(action: 'get' | 'cancel' | 'reschedule', booking: BookingRecord, newStart: () => Date, db: Db, clock: Clock, calendars: Calendars, log: Log, sheets: Sheets, guard: Guard): Promise<GuestView> {
  const id = booking.id
  const now = clock.now()
  const host = (await db.hostById(booking.host_id, sinceFor(now))) ?? fail('AVA-3006')
  const erow = host.eventTypes.find((e) => e.id === booking.event_type_id) ?? fail('AVA-3006')
  let row = booking
  const eventId = row.google_event_id
  const cal = action === 'get' ? null : await soft('connect', log, () => calendars.forHost(host.profile.id), null)

  const changed = action === 'reschedule' || (action === 'cancel' && row.status !== 'cancelled')
  if (action === 'cancel' && row.status !== 'cancelled') {
    await db.updateBooking(id, { status: 'cancelled' })
    row = { ...row, status: 'cancelled' }
    if (cal && eventId) await soft('cancel', log, () => cal.cancel(eventId, row.google_calendar_id), undefined)
  } else if (action === 'reschedule') {
    if (row.status === 'cancelled' || row.status === 'failed') fail('AVA-3007')
    if (await isPaused(calendars, host.profile.id, now, log)) fail('AVA-3009') // cancelling still works
    const start = newStart()
    const DAY_MS = 86_400_000
    const busy = cal ? await soft('busy', log, () => cal.busy(new Date(start.getTime() - DAY_MS), new Date(start.getTime() + DAY_MS)), []) : []
    // Its own current slot doesn't count. (Its Google event is busy time too, so remove that one from busy.)
    const own = { start: new Date(row.start_utc).getTime(), end: new Date(row.end_utc).getTime() }
    const others = busy.filter((x) => !(x.start.getTime() === own.start && x.end.getTime() === own.end))
    const check = recheck(schedulingContext(host, erow.slug, id), start, now, others)
    if (!check.ok) return fail(check.code)
    await guard.move(id) // cancelling is never limited
    try {
      await db.updateBooking(id, { start_utc: start.toISOString(), end_utc: check.end.toISOString() })
    } catch (e) {
      if (dbCode(e) === '23P01') fail('AVA-3001')
      throw e
    }
    row = { ...row, start_utc: start.toISOString(), end_utc: check.end.toISOString() }
    if (cal && eventId) await soft('move', log, () => cal.move(eventId, start, check.end, row.google_calendar_id), undefined)
  }

  const own = erow.meeting === ONLINE_LINK ? await soft('details', log, async () => (await db.meetingDetails?.(erow.id)) ?? null, null) : null
  if (action !== 'get') {
    const sheetRow: SheetBooking = {
      id, status: row.status, start: row.start_utc, end: row.end_utc, timeZone: host.profile.time_zone, meeting: erow.title,
      guestName: row.guest_name, guestEmail: row.guest_email, guestPhone: row.guest_phone, notes: row.notes, meetUrl: row.meet_url ?? own?.join_link ?? null,
      source: row.source, createdAt: row.created_at, updatedAt: now.toISOString(),
    }
    const sheet = await soft('sheet-connect', log, () => sheets.forHost(host.profile.id), null)
    if (sheet) await soft('sheet', log, () => sheet.upsert(sheetRow), undefined)
    // Only a real change is worth an email (cancelling twice changes nothing).
    if (sheets.notify && changed) await soft('mail', log, () => sheets.notify!(host.profile.id, action === 'cancel' ? 'cancelled' : 'moved', sheetRow), undefined)
  }

  return {
    id, hostName: host.profile.name, hostHandle: host.profile.handle ?? '', hostTimeZone: host.profile.time_zone,
    hostPlace: host.profile.place ?? undefined, eventSlug: erow.slug, eventTitle: erow.title, durationMin: erow.duration_min,
    meeting: erow.meeting, start: row.start_utc, end: row.end_utc, status: row.status === 'failed' ? 'cancelled' : row.status,
    meetUrl: row.meet_url ?? undefined, joinUrl: row.status === 'cancelled' ? undefined : own?.join_link ?? undefined,
    description: erow.description ?? undefined, invited: !!row.google_event_id,
  }
}
