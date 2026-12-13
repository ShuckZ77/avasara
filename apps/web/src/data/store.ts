// The one contract every screen uses for data. Adapters: LocalStore (now, in this browser),
// SupabaseStore (Day 2+, real shared links), SQLite (P8 self-hosting). Screens never import an adapter.
import type { HostAccount, PublicHost } from '@core/model.ts'
import type { WeeklyHours } from '@core/types.ts'
import { LocalStore } from './local-store'

export interface GuestDetails {
  name: string
  email: string
  phone?: string
  notes?: string
}

export interface BookingReceipt {
  id: string
  start: Date
  end: Date
  cancelToken: string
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
  /** Public profile + active meeting types, or null if no such link (AVA-2001). */
  getPublicHost(handle: string): Promise<PublicHost | null>
  /** Free start times in [from, to) for one meeting type. Guests never see bookings themselves. */
  getFreeSlots(q: { handle: string; eventSlug: string; from: Date; to: Date }): Promise<Date[]>
  /** Re-checks the time on the "server" side; throws AvasaraError AVA-3001/3005 if it is no longer bookable. */
  createBooking(input: { handle: string; eventSlug: string; start: Date; guest: GuestDetails }): Promise<BookingReceipt>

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
}

let instance: DataStore | null = null

/** Picks the adapter from config. VITE_DATA_STORE=supabase arrives with Day 2; local is the default. */
export function getStore(): DataStore {
  if (!instance) {
    instance = new LocalStore()
    // Development only: inspect the store from the browser console (window.__avasara.store).
    if (import.meta.env.DEV) (window as unknown as { __avasara: object }).__avasara = { store: instance }
  }
  return instance
}

/** Tests only. */
export function setStore(store: DataStore | null) {
  instance = store
}
