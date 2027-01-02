// Guest booking API: the logic behind the `slots`, `book` and `manage` server functions.
// Pure TypeScript with Web APIs only (crypto, Date), so it runs in Deno (Supabase) and in Vitest (Node).
// The database sits behind the `Db` interface; _shared/db.ts implements it with the service role.
// Rules: validate everything from the browser, re-check every time with the SAME scheduling code as the app
// (core/scheduling.ts), store only the SHA-256 of the guest's link token, never log personal data.
import { inviteFor, tellGoogle } from './calendar-sync.ts'
import { changeUntil } from './core/changes.ts'
import { AvasaraError, hostCalls, IN_PERSON, linkInName, nameFromGoogle, usesOwnLink } from './core/model.ts'
import { checkAnswers, plainText, questionsFrom, type Answer } from './core/questions.ts'
import type { BookingRow, EventTypeRow, ProfileRow } from './core/rows.ts'
import { freeStarts, recheck, schedulingContext, type HostData } from './core/scheduling.ts'
import type { TimeRange } from './core/types.ts'
import { PAUSE_AFTER_BROKEN_MS } from './core/limits.ts'
import type { NewEvent } from './google.ts'
import type { GooglePerson } from './google-id.ts'
import { noGuard, type Guard } from './guard.ts'
import type { SheetBooking } from './sheet-row.ts'

/** A stored booking, as the server reads it. */
export type BookingRecord = BookingRow & { meet_url: string | null }

/** The host's Google Calendar, when connected and healthy (see calendar-access in db.ts). */
export interface HostCalendar {
  busy(from: Date, to: Date): Promise<TimeRange[]>
  /** `calendarId`: where the event went (the Avasara calendar), or null for the host's main calendar. */
  create(e: Omit<NewEvent, 'hostEmail' | 'reminders'>): Promise<{ id: string; meetUrl: string | null; calendarId?: string | null }>
  /** `calendarId`: the calendar the event is in, as stored with the booking (null = main calendar). Throws GoogleNotFound
   *  when the host deleted the event or its calendar. */
  move(eventId: string, start: Date, end: Date, calendarId?: string | null): Promise<void>
  /** Without `calendarId`: where new bookings go. 'gone': it wasn't there. Throws when the event is in another
   *  calendar that can't be reached (the host connected a different Google account), so nobody is told it worked. */
  cancel(eventId: string, calendarId?: string | null): Promise<'removed' | 'gone' | void>
  /** Did the host delete this event in Google? Throws when Google can't say. */
  deleted?(eventId: string, calendarId?: string | null): Promise<boolean>
}
/** Null when the host hasn't connected Google (or must reconnect): booking then works without the calendar. */
export interface Calendars {
  forHost(hostId: string): Promise<HostCalendar | null>
  /** When the host's Google connection was marked broken (revoked or expired); null when healthy or never connected. */
  brokenSince?(hostId: string): Promise<Date | null>
  /** Runs `work` after the answer has gone out, again if it fails (db.ts). Without it, a change Google missed stays missed. */
  later?(what: string, work: () => Promise<void>): void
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
  /** Tells the host about a booking a guest (or the host's own program) made, moved or cancelled: an alert on
   *  their devices (push-api.ts). Runs after the answer, never blocks it. Absent for the host's own changes in the app. */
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
  /** The host's own link, address and invite words for one meeting type; null when they set none. */
  meetingDetails?(eventTypeId: string): Promise<MeetingDetails | null>
  /** Throws { code: '23P01' } when the time overlaps (the database's double-booking guard). */
  insertBooking(row: Omit<BookingRecord, 'created_at' | 'google_event_id' | 'meet_url'>): Promise<void>
  /** `still`: only while the booking has this status and start; false when it was cancelled or moved meanwhile. */
  updateBooking(id: string, patch: Partial<Pick<BookingRecord, 'start_utc' | 'end_utc' | 'status' | 'google_event_id' | 'meet_url' | 'google_calendar_id' | 'change_notice_min' | 'late_cancel' | 'attended' | 'coming_start'>>, still?: Pick<BookingRecord, 'status' | 'start_utc'>): Promise<boolean | void>
}

/** `address`: missing until migration 0015 is run. */
export interface MeetingDetails { join_link: string | null; invite_note: string | null; address?: string | null }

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
  /** Where an in-person meeting happens, for people who booked. */
  address?: string
  /** The host's words about this meeting. */
  description?: string
  /** Google has the event, so it also emailed the guest an invite. After a move or cancel: Google accepted THIS change. */
  invited?: boolean
  /** Until when the guest may move or cancel (ISO). Only for the guest; missing: until the start. */
  changeUntil?: string
  /** The host's rule for this booking, in minutes before the start: it counts again from a new time. */
  changeNoticeMin?: number
  /** That moment has passed. Said by the server, because a phone's clock can be wrong. */
  late?: true
  /** The guest's answers to the host's own questions. */
  answers?: Answer[]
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
  'AVA-3010': "This meeting has already started, so it can't be moved or cancelled here. Contact the host instead.",
  'AVA-3011': "It's too late to change this booking here. Contact the host.",
  'AVA-3012': 'The questions changed. Check your answers and confirm again.',
  'AVA-3013': 'This host asks guests to sign in with Google. Sign in and confirm again.',
}
export const fail = (code: string): never => { throw new AvasaraError(code, MESSAGES[code] ?? 'Something went wrong. Try again.') }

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
export function sameHex(a: string, b: string) {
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

/** What a guest's first view needs, in one answer. Never the address or the host's own link. */
export interface PageView {
  profile: Pick<ProfileRow, 'id' | 'handle' | 'name' | 'headline' | 'place' | 'time_zone'>
  eventTypes: EventTypeRow[]
  /** Free start times in [from, to) per meeting type (the first few types; others are asked for when picked). */
  free: Record<string, string[]>
  /** Booking is paused: the host's Google connection has been broken for 48 hours. */
  paused?: true
}
const PAGE_TYPES = 5
/** The columns of a meeting type guests may see. A fixed list, because db.ts reads the whole row. */
const PUBLIC_TYPE = ['id', 'host_id', 'slug', 'title', 'description', 'meeting', 'duration_min', 'interval_min', 'buffer_before_min', 'buffer_after_min', 'min_notice_min', 'window_days', 'daily_cap', 'active', 'created_at'] as const
const publicType = (row: EventTypeRow) => ({
  ...Object.fromEntries(PUBLIC_TYPE.map((k) => [k, row[k]])) as unknown as EventTypeRow,
  // Once migration 0016 has been run.
  ...(row.change_notice_min === undefined ? {} : { change_notice_min: row.change_notice_min }), ...(row.questions === undefined ? {} : { questions: questionsFrom(row.questions) }),
  ...(row.guest_google === undefined ? {} : { guest_google: row.guest_google }),
})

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
  const eventTypes = await Promise.all(host.eventTypes.filter((e) => e.active).sort((a, z) => a.created_at.localeCompare(z.created_at)).map(async (e) => {
    const address = e.meeting === IN_PERSON ? (await soft('details', log, async () => db.meetingDetails?.(e.id), null))?.address : null
    return { ...publicType(e), ...(address ? { has_address: true as const } : {}) }
  }))
  const shown = { id, handle: host.profile.handle, name, headline, place, time_zone }
  if (eventTypes.length && await isPaused(calendars, id, now, log)) return { profile: shown, eventTypes, free: {}, paused: true }
  const cal = eventTypes.length ? await soft('connect', log, () => calendars.forHost(id), null) : null
  const busy = cal ? await soft('busy', log, () => cal.busy(from, to), []) : []
  const free = Object.fromEntries(eventTypes.slice(0, PAGE_TYPES).map((e) =>
    [e.slug, freeStarts(schedulingContext(host, e.slug), from, to, now, busy).map((d) => d.toISOString())]))
  return { profile: shown, eventTypes, free }
}

/** For the link preview (apps/web/src/lib/link-preview.ts). Nothing the booking page doesn't show; at most 2 meetings: enough to know "one" or "several". */
export interface CardView { card: { name: string; headline: string | null; meetings: { title: string; minutes: number; place: string }[] } | null }

/** POST slots { action: 'card', handle } -> what a link preview says. An unknown name is no card, not an error. */
async function card(input: unknown, db: Db, clock: Clock, guard: Guard = noGuard): Promise<CardView> {
  const { handle } = input as Body
  if (typeof handle !== 'string' || !HANDLE.test(handle)) return { card: null }
  const [host] = await Promise.all([db.hostByHandle(handle, sinceFor(clock.now())), guard.visitor('card')])
  if (!host) return { card: null }
  const open = host.eventTypes.filter((e) => e.active).sort((a, z) => a.created_at.localeCompare(z.created_at))
  return { card: { name: host.profile.name, headline: host.profile.headline, meetings: open.slice(0, 2).map((e) => ({ title: e.title, minutes: e.duration_min, place: e.meeting })) } }
}

/** The `slots` function: a guest's first view (action "page"), a link preview (action "card") or one meeting type's free times. */
export const slotsOrPage = (input: unknown, ...rest: [Db, Clock, Calendars?, Log?, Guard?]): Promise<PageView | CardView | { slots: string[]; paused?: true }> => {
  const action = (input as Body | null)?.action
  return action === 'page' ? page(input, ...rest) : action === 'card' ? card(input, rest[0], rest[1], rest[4]) : slots(input, ...rest)
}

/** Who is asking, as the SERVER found out (an API key, a session). Never set from what the browser sent. */
export interface BookedBy {
  /** The host's own program: their questions are not asked, nor for a Google sign-in. */
  api?: true
  /** The host, for a guest ("Book next", hostBook in host-api.ts): no Google sign-in is asked. */
  host?: true
  /** Checks a guest's Google sign-in (google-id.ts). Null: refused. Throws when Google's keys can't be read. */
  google?: (credential: string) => Promise<GooglePerson | null>
}

/** Right after saving: does the time still fit beside the host's other bookings? Two people can be checked at the same moment,
 *  before either is saved. The database refuses a real overlap; "most per day" and breaks between meetings are looked at again
 *  here. `first`: only bookings made before this one count, so of two new ones exactly one stays. Our own trouble: it stays. */
function crowdedOut(b: BookingRecord, slug: string, first: boolean, now: Date, db: Db, log: Log): Promise<boolean> {
  return soft('second-look', log, async () => {
    const host = await db.hostById(b.host_id, sinceFor(now))
    if (!host) return false
    const made = (x: { id: string; created_at?: string }) => Date.parse(x.created_at ?? '') || 0
    const mine = host.bookings.find((x) => x.id === b.id) ?? b
    const others = host.bookings.filter((x) => x.id !== b.id && (!first || made(x) < made(mine) || (made(x) === made(mine) && x.id < b.id)))
    return !recheck(schedulingContext({ ...host, bookings: others }, slug), new Date(b.start_utc), now).ok
  }, false)
}

/** POST book { handle, eventSlug, start, guest: { name, email, phone?, notes?, answers?, credential? }, source?, botToken? } -> receipt with the private token.
 *  `credential`: the guest's Google sign-in. When the meeting asks for one, name and email come from it, not from the form. */
export async function book(input: unknown, db: Db, clock: Clock, calendars: Calendars = noCalendars, log: Log = noLog, sheets: Sheets = noSheets, guard: Guard = noGuard, how: BookedBy = {}): Promise<{ id: string; start: string; end: string; token: string; meetUrl: string | null; joinUrl: string | null; address?: string; changeUntil?: string; invited: boolean; /** Google is being tried again in the background. */ inviteLater?: true }> {
  const b = asBody(input)
  const handle = str(b, 'handle', HANDLE, { max: 30 })!
  const eventSlug = str(b, 'eventSlug', SLUG, { max: 60 })!
  const start = time(b, 'start')
  const g = asBody(b.guest)
  const credential = str(g, 'credential', ANY, { optional: true, max: 4096 })
  let name = plainText(str(g, 'name', ANY, { optional: !!credential, max: 80 }) ?? '')
  let email = (str(g, 'email', ANY, { optional: !!credential, max: 254 }) ?? '').trim()
  const phone = str(g, 'phone', PHONE, { optional: true, max: 20 })
  const notes = plainText(str(g, 'notes', ANY, { optional: true, max: 1000 }) ?? '')
  const source = str(b, 'source', SOURCE, { optional: true, max: 20 })
  const botToken = str(b, 'botToken', ANY, { optional: true, max: 2048 })
  const checkPerson = () => {
    if (name.length < 2 || !EMAIL.test(email)) fail('AVA-2005')
    if (linkInName(name)) throw new AvasaraError('AVA-2005', 'Enter your name without a link.')
  }
  if (!credential) checkPerson()

  const now = clock.now()
  const [found] = await Promise.all([db.hostByHandle(handle, sinceFor(now)), guard.visitor('book', botToken)])
  const host = found ?? fail('AVA-2001')
  const ctx = schedulingContext(host, eventSlug)
  const byPhone = hostCalls(ctx.eventType.meeting)
  if (byPhone && !phone) fail('AVA-2005') // the host calls the guest, so a number is needed
  if (await isPaused(calendars, ctx.profile.id, now, log)) fail('AVA-3009')
  const erow = host.eventTypes.find((e) => e.id === ctx.eventType.id)!
  const person = erow.guest_google && !how.api && !how.host ? (credential && await how.google?.(credential)) || fail('AVA-3013') : null
  if (person) { name = nameFromGoogle(person.name, person.email); email = person.email }
  if (credential) checkPerson()
  const given = how.api ? null : checkAnswers(questionsFrom(erow.questions), g.answers)
  if (given && !given.ok) return fail('AVA-3012')
  const [cal, details] = await Promise.all([
    soft<HostCalendar | null | undefined>('connect', log, () => calendars.forHost(ctx.profile.id), undefined), // undefined: try again later
    soft('details', log, async () => (await db.meetingDetails?.(ctx.eventType.id)) ?? null, null),
  ])
  const joinUrl = usesOwnLink(ctx.eventType.meeting) ? details?.join_link ?? null : null
  const address = ctx.eventType.meeting === IN_PERSON ? details?.address : null
  const DAY_MS = 86_400_000
  const busy = cal ? await soft('busy', log, () => cal.busy(new Date(start.getTime() - DAY_MS), new Date(start.getTime() + DAY_MS)), []) : []
  const check = recheck(ctx, start, now, busy)
  if (!check.ok) return fail(check.code)
  // Counted only for a time that can really be booked, so failed tries don't use up the guest's or the host's limit.
  await guard.booking(ctx.profile.id, email)

  const token = hex(crypto.getRandomValues(new Uint8Array(16))) // 128 bits; only its hash is stored
  const id = crypto.randomUUID()
  const row = {
    id, host_id: ctx.profile.id, event_type_id: ctx.eventType.id, guest_name: name, guest_email: email,
    guest_phone: phone ?? null, notes: notes || null, start_utc: start.toISOString(), end_utc: check.end.toISOString(),
    status: 'confirmed' as const, source: source ?? null, manage_token_hash: await sha256(token),
    // Migration 0016 has been run: the meeting's rule is kept with the booking, so changing the meeting never changes it.
    ...(erow.change_notice_min === undefined ? {} : { change_notice_min: erow.change_notice_min, answers: given?.answers.length ? given.answers : null }),
    ...(erow.guest_google === undefined ? {} : { guest_verified: !!person }),
  }
  const saved: BookingRecord = { ...row, created_at: now.toISOString(), google_event_id: null, meet_url: null }
  try {
    await db.insertBooking(row)
  } catch (e) {
    if (dbCode(e) === '23P01') fail('AVA-3001') // someone else took it between the check and the insert
    throw e
  }
  if (await crowdedOut(saved, erow.slug, true, now, db, log)) {
    await db.updateBooking(id, { status: 'failed' })
    fail('AVA-3001')
  }
  // The event in the host's calendar, with a Meet link; Google emails the guest the invite.
  const link = clock.site ? `${clock.site}/b/${id}#${token}` : undefined
  const done = await tellGoogle('create', saved, cal, calendars, db, async (now) => inviteFor(now, ctx.eventType, ctx.profile.name, details, link), log)
  const meetUrl = done?.meet_url ?? null
  // The host's sheet mirror (if on): one row per booking. And the email to the host (if on).
  const sheetRow: SheetBooking = {
    id, status: 'confirmed', start: start.toISOString(), end: check.end.toISOString(), timeZone: ctx.profile.timeZone, meeting: ctx.eventType.title,
    guestName: name, guestEmail: email, guestPhone: phone ?? null, notes: notes || null, meetUrl: meetUrl ?? joinUrl, source: source ?? null,
    createdAt: now.toISOString(), updatedAt: now.toISOString(), answers: saved.answers,
  }
  const sheet = await soft('sheet-connect', log, () => sheets.forHost(ctx.profile.id), null)
  if (sheet) await soft('sheet', log, () => sheet.upsert(sheetRow, true), undefined)
  if (sheets.notify) await soft('mail', log, () => sheets.notify!(ctx.profile.id, 'new', sheetRow), undefined)
  return { id, start: start.toISOString(), end: check.end.toISOString(), token, meetUrl, joinUrl, ...(address ? { address } : {}), ...(saved.change_notice_min ? { changeUntil: changeUntil(saved).toISOString() } : {}), invited: !!done, ...(!done && cal !== null && calendars.later ? { inviteLater: true as const } : {}) }
}

/** POST manage { action: get | cancel | reschedule, id, token, start?, cantCome? } -> the guest's view of the booking. */
export async function manage(input: unknown, db: Db, clock: Clock, calendars: Calendars = noCalendars, log: Log = noLog, sheets: Sheets = noSheets, guard: Guard = noGuard): Promise<GuestView> {
  const b = asBody(input)
  const action = str(b, 'action', /^(get|cancel|reschedule)$/, { max: 12 })!
  const id = str(b, 'id', UUID, { max: 36 })!
  const token = str(b, 'token', TOKEN, { max: 32 })!
  const [booking] = await Promise.all([db.bookingById(id), guard.visitor('manage')])
  // Same answer for "no such booking" and "wrong token", so the link can't be probed.
  const hash = await sha256(token)
  if (!booking || !booking.manage_token_hash || !sameHex(hash, booking.manage_token_hash)) fail('AVA-3006')

  return changeBooking(action as 'get' | 'cancel' | 'reschedule', booking!, () => time(b, 'start'), db, clock, calendars, log, sheets, guard, { token, ...(b.cantCome === true ? { cantCome: true } : {}) })
}

/** Reads, cancels or moves a booking the caller has ALREADY proven to own (the guest by their link, the host by their
 *  API key). One path for both, so the rules, Google and the sheet always behave the same.
 *  `guest`: set when the GUEST asks. They can't change a meeting that has started, or after the host's time limit
 *  (core/changes.ts); a host may need to put one right. `cantCome`: after the limit they may still say they can't come,
 *  which cancels and is marked as late. `onlyThen`: cancel only the time they were looking at, not one the host moved it to. */
export async function changeBooking(action: 'get' | 'cancel' | 'reschedule', booking: BookingRecord, newStart: () => Date, db: Db, clock: Clock, calendars: Calendars, log: Log, sheets: Sheets, guard: Guard, guest?: { token?: string; cantCome?: true; onlyThen?: true }): Promise<GuestView> {
  const id = booking.id
  const now = clock.now()
  const host = (await db.hostById(booking.host_id, sinceFor(now))) ?? fail('AVA-3006')
  const erow = host.eventTypes.find((e) => e.id === booking.event_type_id) ?? fail('AVA-3006')
  let row = booking
  if (guest && action !== 'get' && row.status !== 'cancelled' && new Date(row.start_utc) <= now) fail('AVA-3010')
  const late = !!guest && action !== 'get' && row.status !== 'cancelled' && now > changeUntil(row)
  if (late && !(action === 'cancel' && guest.cantCome)) fail('AVA-3011')
  const cal = action === 'get' ? null : await soft<HostCalendar | null | undefined>('connect', log, () => calendars.forHost(host.profile.id), undefined)
  const link = clock.site && guest?.token ? `${clock.site}/b/${id}#${guest.token}` : undefined
  const tell = (what: string) => tellGoogle(what, row, cal, calendars, db, async (now) => inviteFor(now, erow, host.profile.name, (await db.meetingDetails?.(erow.id)) ?? null, link), log)
  let invited = !!row.google_event_id

  const changed = action === 'reschedule' || (action === 'cancel' && row.status !== 'cancelled')
  if (action === 'cancel' && row.status !== 'cancelled') {
    // `late` needs a stored rule, so the column is there.
    const change = { status: 'cancelled' as const, ...(late ? { late_cancel: true } : {}) }
    // Connecting to Google took a moment: a second tap, or the host, may have been faster. Only one of them tells people.
    if (await db.updateBooking(id, change, row) === false) {
      const fresh = (await db.bookingById(id)) ?? fail('AVA-3006')
      return changeBooking(fresh.status === 'confirmed' && !guest?.onlyThen ? 'cancel' : 'get', fresh, newStart, db, clock, calendars, log, sheets, guard, guest)
    }
    row = { ...row, ...change }
    invited = !!(await tell('cancel')) && invited
  } else if (action === 'reschedule') {
    if (row.status === 'cancelled' || row.status === 'failed') fail('AVA-3007')
    if (await isPaused(calendars, host.profile.id, now, log)) fail('AVA-3009') // cancelling still works
    const start = newStart()
    const DAY_MS = 86_400_000
    const busy = cal ? await soft('busy', log, () => cal.busy(new Date(start.getTime() - DAY_MS), new Date(start.getTime() + DAY_MS)), []) : []
    // Its own current slot doesn't count. (Its Google event is busy time too, so remove that one from busy.)
    const own = { start: new Date(row.start_utc).getTime(), end: new Date(row.end_utc).getTime() }
    // Google can join back-to-back meetings into one block, so cut our time out of it and keep the rest.
    const others = busy.flatMap((x) => (x.start.getTime() <= own.start && x.end.getTime() >= own.end
      ? [{ start: x.start, end: new Date(own.start) }, { start: new Date(own.end), end: x.end }].filter((r) => r.end > r.start) : [x]))
    const check = recheck(schedulingContext(host, erow.slug, id), start, now, others)
    if (!check.ok) return fail(check.code)
    await guard.move(id) // cancelling is never limited
    const change = {
      start_utc: start.toISOString(), end_utc: check.end.toISOString(),
      // Once migration 0016 has been run: nobody has come, or said they will, to the new time yet, and when the host picked it, the guest may
      // answer until it starts.
      ...('coming_start' in row ? { attended: null, coming_start: null, ...(guest ? {} : { change_notice_min: null }) } : {}),
    }
    let saved: boolean | void
    try {
      saved = await db.updateBooking(id, change, row)
    } catch (e) {
      if (dbCode(e) === '23P01') fail('AVA-3001')
      throw e
    }
    // Cancelled or moved by the other side while we asked Google: start again from what is true now.
    if (saved === false) return changeBooking('reschedule', (await db.bookingById(id)) ?? fail('AVA-3006'), newStart, db, clock, calendars, log, sheets, guard, guest)
    const before = row
    row = { ...row, ...change }
    if (await crowdedOut(row, erow.slug, false, now, db, log)) {
      const back = Object.fromEntries(Object.keys(change).map((k) => [k, before[k as keyof BookingRecord]])) as typeof change
      // The old time can be gone by now: then the move stands, which is better than no booking.
      if (await soft('move-back', log, () => db.updateBooking(id, back, row), false) !== false) fail('AVA-3001')
    }
    const done = await tell('move')
    invited = !!done
    row = done ?? row
  }

  const details = usesOwnLink(erow.meeting) || erow.meeting === IN_PERSON ? await soft('details', log, async () => db.meetingDetails?.(erow.id), null) : null
  const joinUrl = usesOwnLink(erow.meeting) ? details?.join_link ?? undefined : undefined
  const address = erow.meeting === IN_PERSON ? details?.address || undefined : undefined
  if (action !== 'get') {
    const sheetRow: SheetBooking = {
      id, status: row.status, start: row.start_utc, end: row.end_utc, timeZone: host.profile.time_zone, meeting: erow.title,
      guestName: row.guest_name, guestEmail: row.guest_email, guestPhone: row.guest_phone, notes: row.notes, meetUrl: row.meet_url ?? joinUrl ?? null,
      source: row.source, createdAt: row.created_at, updatedAt: now.toISOString(), answers: row.answers, ...(late ? { late: true as const } : {}),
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
    meetUrl: row.meet_url ?? undefined, ...(row.status === 'cancelled' ? {} : { joinUrl, address }),
    description: erow.description ?? undefined, invited,
    ...(guest && row.change_notice_min && row.status === 'confirmed' && new Date(row.start_utc) > now ? { changeUntil: changeUntil(row).toISOString(), changeNoticeMin: row.change_notice_min, ...(now > changeUntil(row) ? { late: true as const } : {}) } : {}),
    ...(row.answers?.length ? { answers: row.answers } : {}),
  }
}
