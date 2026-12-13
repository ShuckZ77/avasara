// Product analytics: own, privacy-first, no cookies, no personal data. Tracking plan: docs/modules/analytics.md
import type { DayPart } from '@/lib/format'

/** Every event and the only properties it may carry. Never add names, emails, phones, notes or exact times. */
export interface EventMap {
  page_viewed: { path: string }
  cta_clicked: { cta: 'get_link' | 'see_booking_page' | 'how_it_works' }
  demo_booked: Record<string, never>
  booking_page_opened: { host_known: boolean }
  event_type_selected: { duration_min: number }
  time_picked: { part: DayPart; days_ahead: number }
  details_started: Record<string, never>
  details_invalid: { fields: string[] }
  booking_completed: { duration_min: number; days_ahead: number; tz_differs: boolean }
  timezone_changed: Record<string, never>
  part_of_day_switched: { part: DayPart }
  theme_changed: { theme: 'light' | 'dark' | 'system' }
  host_signed_in: { new_host: boolean }
  setup_completed: { days_per_week: number; duration_min: number }
  link_shared: { via: 'copy' | 'whatsapp' | 'open' }
  guest_rescheduled: { days_moved: number }
  guest_cancelled: Record<string, never>
}
export type EventName = keyof EventMap

/** Allowed property keys per event (runtime guard against accidental personal data). */
const ALLOWED: { [E in EventName]: (keyof EventMap[E])[] } = {
  page_viewed: ['path'],
  cta_clicked: ['cta'],
  demo_booked: [],
  booking_page_opened: ['host_known'],
  event_type_selected: ['duration_min'],
  time_picked: ['part', 'days_ahead'],
  details_started: [],
  details_invalid: ['fields'],
  booking_completed: ['duration_min', 'days_ahead', 'tz_differs'],
  timezone_changed: [],
  part_of_day_switched: ['part'],
  theme_changed: ['theme'],
  host_signed_in: ['new_host'],
  setup_completed: ['days_per_week', 'duration_min'],
  link_shared: ['via'],
  guest_rescheduled: ['days_moved'],
  guest_cancelled: [],
}

export interface TrackedEvent {
  name: EventName
  props: Record<string, unknown>
  ts: string
  session: string
  width: 'phone' | 'tablet' | 'desktop'
}

export const STORAGE_KEY = 'avasara-events'
const MAX_EVENTS = 500

/** Where events go. Now: this browser. After Supabase: an insert-only `events` table (same call sites). */
export type Sink = (e: TrackedEvent) => void

const localSink: Sink = (e) => {
  try {
    const list = readEvents()
    list.push(e)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(-MAX_EVENTS)))
  } catch {
    /* storage full or blocked: drop silently, analytics must never break the app */
  }
}
let sinks: Sink[] = [localSink]
export function setSinks(next: Sink[]) {
  sinks = next
}

function optedOut(): boolean {
  const n = navigator as Navigator & { globalPrivacyControl?: boolean }
  return n.doNotTrack === '1' || n.globalPrivacyControl === true
}

function sessionId(): string {
  try {
    let id = sessionStorage.getItem('avasara-session')
    if (!id) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, '0')).join('')
      sessionStorage.setItem('avasara-session', id)
    }
    return id
  } catch {
    return 'nosession'
  }
}

const widthBucket = (): TrackedEvent['width'] => (window.innerWidth < 640 ? 'phone' : window.innerWidth < 1024 ? 'tablet' : 'desktop')

type Args<E extends EventName> = EventMap[E] extends Record<string, never> ? [] : [EventMap[E]]

/** Record one product event. Safe to call anywhere; never throws. */
export function track<E extends EventName>(name: E, ...args: Args<E>): void {
  if (optedOut()) return
  const raw = (args[0] ?? {}) as Record<string, unknown>
  const props: Record<string, unknown> = {}
  for (const k of ALLOWED[name] as string[]) if (k in raw) props[k] = raw[k]
  const event: TrackedEvent = { name, props, ts: new Date().toISOString(), session: sessionId(), width: widthBucket() }
  if (import.meta.env.DEV) console.debug('[track]', name, props)
  for (const s of sinks) s(event)
}

export function readEvents(): TrackedEvent[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as TrackedEvent[]
  } catch {
    return []
  }
}

export function clearEvents() {
  try { localStorage.removeItem(STORAGE_KEY) } catch { /* ignore */ }
}

export interface FunnelStep { label: string; event: EventName; sessions: number; ofStart: number; ofPrevious: number }

/** Booking funnel by unique sessions: opened -> picked a time -> entered details -> booked. */
export function bookingFunnel(events: TrackedEvent[]): FunnelStep[] {
  const steps: [string, EventName][] = [
    ['Opened a booking page', 'booking_page_opened'],
    ['Picked a time', 'time_picked'],
    ['Started details', 'details_started'],
    ['Booked', 'booking_completed'],
  ]
  const counts = steps.map(([, ev]) => new Set(events.filter((e) => e.name === ev).map((e) => e.session)).size)
  return steps.map(([label, event], i) => ({
    label,
    event,
    sessions: counts[i],
    ofStart: counts[0] ? counts[i] / counts[0] : 0,
    ofPrevious: i === 0 ? 1 : counts[i - 1] ? counts[i] / counts[i - 1] : 0,
  }))
}

/** Count of each event name, most frequent first. */
export function eventCounts(events: TrackedEvent[]): [EventName, number][] {
  const m = new Map<EventName, number>()
  for (const e of events) m.set(e.name, (m.get(e.name) ?? 0) + 1)
  return [...m.entries()].sort((a, b) => b[1] - a[1])
}
