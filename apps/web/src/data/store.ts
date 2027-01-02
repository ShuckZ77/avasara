// The one contract every screen uses for data. Adapters: LocalStore (now, in this browser),
// SupabaseStore (shared database; supabase-store.ts), SQLite (P8 self-hosting). Screens never import an adapter.
import type { EventType, HostAccount, PublicHost } from '@core/model.ts'
import type { Answer, GivenAnswers } from '@core/questions.ts'
import type { WeeklyHours } from '@core/types.ts'
import { cloudConfig } from './config'
import { LocalStore } from './local-store'
import { SupabaseStore } from './supabase-store'

export interface GuestDetails {
  name: string
  email: string
  phone?: string
  notes?: string
  /** Answers to the host's own questions, by question id. */
  answers?: GivenAnswers
  /** Their Google sign-in, when the meeting asks for it: the server then takes name and email from there. Never stored. */
  credential?: string
}

export interface BookingReceipt {
  id: string
  start: Date
  end: Date
  cancelToken: string
  /** Set when the host's Google Calendar created the event (Google also emails the guest the invite). */
  meetUrl?: string
  /** The host's own meeting link (Zoom, Teams...). */
  joinUrl?: string
  /** Where an in-person meeting happens. */
  address?: string
  /** Google is emailing the guest a calendar invite. */
  invited?: boolean
  /** Google didn't answer just now; the invite is being tried again. */
  inviteLater?: boolean
  /** The guest may move or cancel until then. Missing: until the start. */
  changeUntil?: Date
}

export interface SetupInput {
  name: string
  handle: string
  timeZone: string
  weekly: WeeklyHours[]
  firstEvent: { title: string; durationMin: number; meeting: string }
}

export interface DataStore {
  readonly kind: 'local' | 'supabase'
  /** Which database file was run last: 14, 15 or 16. Only for showing or hiding settings; never asked for a guest. */
  schema(): Promise<number>
  /** Public profile + active meeting types, or null if no such link (AVA-2001). */
  getPublicHost(handle: string): Promise<PublicHost | null>
  /** Free start times in [from, to) for one meeting type. Guests never see bookings themselves. */
  getFreeSlots(q: { handle: string; eventSlug: string; from: Date; to: Date }): Promise<Date[]>
  /** Re-checks the time on the "server" side; throws AvasaraError AVA-3001/3005 if it is no longer bookable.
   *  `asHost`: the signed-in host books for a guest on their own page ("Book next"). Their session decides if they may. */
  createBooking(input: { handle: string; eventSlug: string; start: Date; guest: GuestDetails; botToken?: string; source?: string; asHost?: boolean }): Promise<BookingReceipt>

  // ---- Host side (signed in) ----
  /** The signed-in host, or null. */
  currentHost(): Promise<HostAccount | null>
  /** Local: creates a test host in this browser. Supabase: Google sign-in. */
  signIn(): Promise<HostAccount>
  signOut(): Promise<void>
  /** Is this link name free (and valid)? */
  isHandleAvailable(handle: string): Promise<boolean>
  /** Wizard finish: link name, hours and first meeting in one step. Throws AvasaraError on a bad or taken name. */
  completeSetup(input: SetupInput): Promise<HostAccount>

  // ---- Host editing (signed in; each returns the updated account) ----
  /** Name, headline, place, time zone and link name. Changing the link name breaks the old link. */
  saveProfile(input: ProfileInput): Promise<HostAccount>
  /** Create (no id) or update a meeting type. */
  saveEventType(input: EventTypeInput): Promise<HostAccount>
  /** Deletes a meeting type, or pauses it if it already has bookings (history is kept). */
  deleteEventType(id: string): Promise<HostAccount>
  saveHours(weekly: WeeklyHours[]): Promise<HostAccount>
  /** Days off: whole dates with no bookings (local dates in the host's time zone). */
  setDaysOff(days: string[]): Promise<HostAccount>

  // ---- Host bookings ----
  /** All of the signed-in host's bookings, newest start first. */
  listMyBookings(): Promise<HostBooking[]>
  /** Host cancels a booking (status -> cancelled; the time becomes free again). */
  cancelBooking(id: string): Promise<void>
  /** Upcoming bookings whose event the host deleted in Google Calendar. Not in the demo. */
  removedInGoogle?(): Promise<string[]>
  /** Did the guest come? null takes the mark away. AVA-2007 unless it is the host's own confirmed booking and has started. */
  markAttended(id: string, came: boolean | null): Promise<void>
  /** "Still coming?" links for reminders, by booking id. Left out: no link for that one. */
  comingLinks?(ids: string[]): Promise<Record<string, string>>
  /** One of the host's own bookings, shaped like the guest's view (meeting name, link name), for moving it. */
  myBooking(id: string): Promise<GuestBooking>
  /** The host moves their own booking to another free time (same checks as the guest's move; Google tells the guest). */
  moveMyBooking(id: string, start: Date): Promise<GuestBooking>
  /** The host's private note on a booking (empty text removes it). Guests never see it. */
  saveBookingNote(id: string, note: string): Promise<void>
  // ---- "I'm attending": meetings this signed-in person booked with others (matched by their confirmed email) ----
  listAttending(): Promise<GuestBooking[]>
  attendingBooking(id: string): Promise<GuestBooking>
  cancelAttending(id: string, cantCome?: true): Promise<void>
  moveAttending(id: string, start: Date): Promise<GuestBooking>
  /** Booking alerts on this phone or computer (host-actions, _shared/push-api.ts). Not in the demo. */
  readonly push?: {
    status(endpoint?: string): Promise<PushStatus>
    add(subscription: PushSubscriptionJSON): Promise<PushStatus>
    remove(endpoint: string): Promise<PushStatus>
    test(endpoint: string): Promise<boolean>
  }
  /** Visits to the host's page for 8 weeks: counts per day and source. */
  myPageViews(): Promise<PageViews[]>

  // ---- My data and my account (Profile) ----
  /** Everything the host can read about themselves, for one file. Fails rather than leave something out. */
  exportMyData(): Promise<MyData>
  /** Deletes the signed-in host for good and signs out. `confirm`: their own link name. AVA-2008 while a meeting is not over.
   *  `googleRevoked` false: Google didn't confirm that our access ended. */
  deleteMyAccount(confirm: string): Promise<{ googleRevoked: boolean }>

  // ---- Guest "Manage booking" (no account; the secret token from the confirmation link) ----
  /** The guest's booking, if the token matches (AVA-3006 otherwise). */
  getGuestBooking(id: string, token: string): Promise<GuestBooking>
  /** AVA-3011 after the host's time limit, unless `cantCome`: then the booking is cancelled and marked late. */
  guestCancel(id: string, token: string, cantCome?: true): Promise<void>
  /** Moves the booking to a new free start (re-checked like a new booking). */
  guestReschedule(id: string, token: string, start: Date): Promise<GuestBooking>

  // ---- "Still coming?" (the link in a reminder; its token opens nothing else) ----
  /** 'get' changes nothing. `start`: the time the guest answers for; if it has moved since, nothing is saved. */
  coming(what: 'get' | 'yes' | 'no', id: string, token: string, start?: Date): Promise<ComingBooking>
}

/** What the "Still coming?" page shows. `started`: said by the server. */
export type ComingBooking = Pick<GuestBooking, 'hostName' | 'hostHandle' | 'hostTimeZone' | 'eventTitle' | 'eventSlug' | 'durationMin' | 'meeting' | 'start' | 'end'>
  & { status: 'confirmed' | 'cancelled'; saidYes: boolean; started: boolean }

/** `key`: for the browser, null while alerts are not set up. `on`: this device. `others`: how many other devices. */
export interface PushStatus { key: string | null; on: boolean; others: number }

/** `day`: the host's local date. `src`: the link's ?src= tag, or ''. */
export interface PageViews { day: string; src: string; views: number }

export interface GuestBooking {
  id: string
  hostName: string
  hostHandle: string
  hostTimeZone: string
  hostPlace?: string
  eventSlug: string
  eventTitle: string
  durationMin: number
  meeting: string
  start: Date
  end: Date
  status: 'pending' | 'confirmed' | 'cancelled'
  meetUrl?: string
  joinUrl?: string
  /** Where an in-person meeting happens; not once cancelled. */
  address?: string
  /** The host's words about this meeting. */
  description?: string
  /** Google also emailed the guest an invite. */
  invited?: boolean
  /** The guest may move or cancel until then. Missing: until the start (and always for the host). */
  changeUntil?: Date
  /** The host's rule for this booking: minutes before the start. */
  changeNoticeMin?: number
  /** The server says that moment has passed. */
  late?: true
  answers?: Answer[]
}

export interface HostBooking {
  id: string
  eventTitle: string
  durationMin: number
  meeting: string
  guestName: string
  guestEmail: string
  guestPhone?: string
  notes?: string
  meetUrl?: string
  /** The host's own meeting link (Zoom, Teams...), as it is now. */
  joinUrl?: string
  /** Where an in-person meeting happens, as it is now. */
  address?: string
  start: Date
  end: Date
  status: 'pending' | 'confirmed' | 'cancelled'
  createdAt: Date
  /** The link's ?src= tag, e.g. whatsapp. */
  source?: string
  /** Private: only the host sees it. */
  hostNote?: string
  /** These four are missing until the database has them (0016). `guestVerified`: they signed in with Google to book. `attended`: null = not marked. */
  answers?: Answer[]
  guestVerified?: boolean
  attended?: boolean | null
  /** The guest said "I can't come" after the time limit. */
  lateCancel?: boolean
  /** The guest said they are coming, to this time. */
  saidYes?: boolean
}

export interface MyData { host: HostAccount; bookings: HostBooking[] }
export interface ProfileInput { name: string; headline?: string; place?: string; timeZone: string; handle: string }
export type EventTypeInput = Omit<EventType, 'id' | 'hostId' | 'slug'> & { id?: string; slug?: string }

let instance: DataStore | null = null

/** Picks the adapter from config: VITE_DATA_STORE=supabase (+ URL and publishable key) for the shared database; local otherwise. */
export function getStore(): DataStore {
  if (!instance) {
    const cloud = cloudConfig()
    instance = cloud ? new SupabaseStore(cloud) : new LocalStore()
    // Development only: inspect the store from the browser console (window.__avasara.store).
    if (import.meta.env.DEV) (window as unknown as { __avasara: object }).__avasara = { store: instance }
  }
  return instance
}

/** Tests only. */
export function setStore(store: DataStore | null) {
  instance = store
}
