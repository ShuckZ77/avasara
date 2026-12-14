// Guest booking API: the logic behind the `slots`, `book` and `manage` server functions.
// Pure TypeScript with Web APIs only (crypto, Date), so it runs in Deno (Supabase) and in Vitest (Node).
// The database sits behind the `Db` interface; _shared/db.ts implements it with the service role.
// Rules: validate everything from the browser, re-check every time with the SAME scheduling code as the app
// (core/scheduling.ts), store only the SHA-256 of the guest's link token, never log personal data.
import { AvasaraError } from './core/model.ts'
import type { BookingRow } from './core/rows.ts'
import { freeStarts, recheck, schedulingContext, type HostData } from './core/scheduling.ts'

/** A stored booking, as the server reads it. */
export type BookingRecord = Omit<BookingRow, 'google_event_id'>

export interface Db {
  /** Host by link name with ALL meeting types, hours, days off, and active bookings ending after `since`. */
  hostByHandle(handle: string, since: Date): Promise<HostData | null>
  hostById(id: string, since: Date): Promise<HostData | null>
  bookingById(id: string): Promise<BookingRecord | null>
  /** Throws { code: '23P01' } when the time overlaps (the database's double-booking guard). */
  insertBooking(row: Omit<BookingRecord, 'created_at'>): Promise<void>
  updateBooking(id: string, patch: Partial<Pick<BookingRecord, 'start_utc' | 'end_utc' | 'status'>>): Promise<void>
}

export interface Clock { now(): Date }

/** What the guest's Manage page shows (same shape as the app's GuestBooking, with ISO times). */
export interface GuestView {
  id: string; hostName: string; hostHandle: string; hostTimeZone: string; hostPlace?: string
  eventSlug: string; eventTitle: string; durationMin: number; meeting: string
  start: string; end: string; status: 'pending' | 'confirmed' | 'cancelled'
}

const MESSAGES: Record<string, string> = {
  'AVA-2001': "This booking link doesn't exist.",
  'AVA-2002': "This meeting type isn't available.",
  'AVA-2005': 'Check the details and try again.',
  'AVA-3001': 'Someone just took that time. Pick another.',
  'AVA-3005': "That time can't be booked anymore.",
  'AVA-3006': "This booking link isn't valid. Check the link in your confirmation.",
  'AVA-3007': 'This booking was cancelled.',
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
export async function slots(input: unknown, db: Db, clock: Clock): Promise<{ slots: string[] }> {
  const b = asBody(input)
  const handle = str(b, 'handle', HANDLE, { max: 30 })!
  const eventSlug = str(b, 'eventSlug', SLUG, { max: 60 })!
  const from = time(b, 'from')
  const to = time(b, 'to')
  if (to <= from || to.getTime() - from.getTime() > 10 * DAY) fail('AVA-2005') // one week view at a time
  const now = clock.now()
  const host = (await db.hostByHandle(handle, sinceFor(now))) ?? fail('AVA-2001')
  return { slots: freeStarts(schedulingContext(host, eventSlug), from, to, now).map((d) => d.toISOString()) }
}

/** POST book { handle, eventSlug, start, guest: { name, email, phone?, notes? }, source? } -> receipt with the private token. */
export async function book(input: unknown, db: Db, clock: Clock): Promise<{ id: string; start: string; end: string; token: string }> {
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
  if (name.length < 2 || !EMAIL.test(email)) fail('AVA-2005')

  const now = clock.now()
  const host = (await db.hostByHandle(handle, sinceFor(now))) ?? fail('AVA-2001')
  const ctx = schedulingContext(host, eventSlug)
  const check = recheck(ctx, start, now)
  if (!check.ok) return fail(check.code)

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
  return { id, start: start.toISOString(), end: check.end.toISOString(), token }
}

/** POST manage { action: get | cancel | reschedule, id, token, start? } -> the guest's view of the booking. */
export async function manage(input: unknown, db: Db, clock: Clock): Promise<GuestView> {
  const b = asBody(input)
  const action = str(b, 'action', /^(get|cancel|reschedule)$/, { max: 12 })!
  const id = str(b, 'id', UUID, { max: 36 })!
  const token = str(b, 'token', TOKEN, { max: 32 })!
  const booking = await db.bookingById(id)
  // Same answer for "no such booking" and "wrong token", so the link can't be probed.
  const hash = await sha256(token)
  if (!booking || !booking.manage_token_hash || !sameHex(hash, booking.manage_token_hash)) fail('AVA-3006')

  const now = clock.now()
  const host = (await db.hostById(booking!.host_id, sinceFor(now))) ?? fail('AVA-3006')
  const erow = host.eventTypes.find((e) => e.id === booking!.event_type_id) ?? fail('AVA-3006')
  let row = booking!

  if (action === 'cancel' && row.status !== 'cancelled') {
    await db.updateBooking(id, { status: 'cancelled' })
    row = { ...row, status: 'cancelled' }
  } else if (action === 'reschedule') {
    if (row.status === 'cancelled' || row.status === 'failed') fail('AVA-3007')
    const start = time(b, 'start')
    const check = recheck(schedulingContext(host, erow.slug, id), start, now) // its own current slot doesn't count
    if (!check.ok) return fail(check.code)
    try {
      await db.updateBooking(id, { start_utc: start.toISOString(), end_utc: check.end.toISOString() })
    } catch (e) {
      if (dbCode(e) === '23P01') fail('AVA-3001')
      throw e
    }
    row = { ...row, start_utc: start.toISOString(), end_utc: check.end.toISOString() }
  }

  return {
    id, hostName: host.profile.name, hostHandle: host.profile.handle ?? '', hostTimeZone: host.profile.time_zone,
    hostPlace: host.profile.place ?? undefined, eventSlug: erow.slug, eventTitle: erow.title, durationMin: erow.duration_min,
    meeting: erow.meeting, start: row.start_utc, end: row.end_utc, status: row.status === 'failed' ? 'cancelled' : row.status,
  }
}
