// Data model shared by every store (local, Supabase, SQLite). Mirrors docs/modules/data.md tables.
// Pure types: no Deno, Node or browser APIs. All instants are UTC Dates.
import type { Question } from './questions.ts'
import type { DateOverride, EventRules, WeeklyHours } from './types.ts'

/** `profiles`: public fields of a host. */
export interface Profile {
  id: string
  handle: string
  name: string
  headline?: string
  timeZone: string
  /** Country or city shown to guests, e.g. "India". */
  place?: string
  /** host: books meetings. admin: runs the installation (P10 admin screens). */
  role?: 'host' | 'admin'
}

/** Where a meeting happens (`event_types.meeting`), as shown to hosts and guests. */
export const GOOGLE_MEET = 'Google Meet'
export const PHONE_CALL = 'Phone call'
export const WHATSAPP_CALL = 'WhatsApp call'
export const IN_PERSON = 'In person'
/** The host's own link (EventType.joinLink): Zoom and Teams by name (core/place.ts), and any other, like Discord. */
export const ONLINE_LINK = 'Online link'
const OWN_LINK = new Set<string>([ONLINE_LINK, 'Zoom', 'Microsoft Teams'])
/** Always ask this; never compare with ONLINE_LINK, which misses the named ones. */
export const usesOwnLink = (meeting: string) => OWN_LINK.has(meeting)
export const MEETING_PLACES = [GOOGLE_MEET, PHONE_CALL, WHATSAPP_CALL, ONLINE_LINK, IN_PERSON]
export const ADDRESS_MAX = 200
/** The host calls the guest (phone or WhatsApp), so the guest must leave a number. */
export const hostCalls = (meeting: string) => meeting === PHONE_CALL || meeting === WHATSAPP_CALL
/** A Meet link is made unless the host calls the guest, uses their own link, or they meet in person. */
export const wantsMeet = (meeting: string) => !hostCalls(meeting) && meeting !== IN_PERSON && !usesOwnLink(meeting)

/** A guest's name becomes the title of an invite sent from the host's account, so no link may hide in it. */
export const linkInName = (name: string) => /https?:|www\.|:\/\//i.test(name)
/** From a Google account. Its name can be empty or one letter: then the start of the address, or all of it. */
export const nameFromGoogle = (name: string, email: string) => ([name, email.split('@')[0]].find((n) => n.trim().length >= 2) ?? email).slice(0, 80)

/** `event_types`: one bookable meeting. */
export interface EventType extends EventRules {
  id: string
  hostId: string
  slug: string
  title: string
  description?: string
  /** Shown to guests, e.g. "Google Meet". */
  meeting: string
  active: boolean
  /** For usesOwnLink(). Only the host and people who booked may see it, so it is never part of a public page. */
  joinLink?: string
  /** The host's own words in the calendar invite (core/invite.ts). Host only. */
  inviteNote?: string
  /** For IN_PERSON: where. Like joinLink, never part of a public page; `hasAddress` is all a guest sees before booking. */
  address?: string
  hasAddress?: boolean
  /** Minutes before the start until a guest may move or cancel (core/changes.ts). Missing: not available yet (before 0016). */
  changeNoticeMin?: number
  /** The host's own questions to guests, part of the public page. Missing: not available yet (before 0016). */
  questions?: Question[]
  /** Guests must sign in with Google, which proves their email. Missing: not available yet (before 0016). */
  guestGoogle?: boolean
  /** The host's private details (link, words, address) couldn't be read: missing here doesn't mean empty. */
  detailsUnknown?: true
}

/** `availability`: weekly hours + date overrides, in the host's time zone. */
export interface Availability {
  hostId: string
  weekly: WeeklyHours[]
  overrides: DateOverride[]
}

export type BookingStatus = 'pending' | 'confirmed' | 'cancelled'

/** Everything a signed-in host can edit. */
export interface HostAccount {
  profile: Profile
  eventTypes: EventType[]
  availability: Availability
  /** Link name, hours and at least one meeting are set. */
  setupComplete: boolean
}

/** Link names: 3-30 of a-z, 0-9 and hyphens, not starting or ending with a hyphen. */
export const HANDLE_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/
/** Words that would clash with app routes or look official. */
export const RESERVED_HANDLES = new Set(['app', 'admin', 'api', 'login', 'logout', 'setup', 'stats', 'settings', 'help', 'support', 'u', 'www', 'avasara', 'privacy', 'terms', 'about', 'docs', 'status', 'db', 'b']) // same list as profiles.handle in 0001_init.sql

/** Why a link name can't be used, or null if it can (availability is checked separately). */
export function handleProblem(handle: string): string | null {
  if (handle.length < 3) return 'Use at least 3 characters.'
  if (handle.length > 30) return 'Use 30 characters or fewer.'
  if (!HANDLE_PATTERN.test(handle)) return 'Use only small letters, numbers and hyphens (not at the start or end).'
  if (RESERVED_HANDLES.has(handle)) return 'That name is reserved. Try another.'
  return null
}

/** What a guest may see about a host. */
export interface PublicHost {
  profile: Profile
  eventTypes: EventType[]
  /** Booking is paused: the host's Google connection has been broken for 48 hours (server: isPaused). */
  paused?: boolean
}

/** Errors carry an AVA code from docs/errors.md and a message safe to show users. */
export class AvasaraError extends Error {
  readonly code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
    this.name = 'AvasaraError'
  }
}
