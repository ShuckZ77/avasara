// The one thing worth doing next on My Home: the first that applies.
import { IN_PERSON, usesOwnLink, type EventType } from '@core/model.ts'
import type { CalendarStatus } from '@/data/supabase-store'

export type NextStepKind = 'reconnect' | 'connect' | 'address' | 'link' | 'share'
export interface Next { kind: NextStepKind; /** The meeting to complete. */ meeting?: EventType }

export function nextStep({ cloud, status, eventTypes, addresses, bookings, later }: {
  cloud: boolean; status: CalendarStatus | null; eventTypes: EventType[]
  /** The database can keep an address (0015). */ addresses: boolean
  /** Ever made; null: not known. */ bookings: number | null
  later: (kind: NextStepKind) => boolean
}): Next | null {
  if (cloud && !status) return null
  if (cloud && status!.connected && !status!.healthy) return { kind: 'reconnect' }
  if (cloud && !status!.calendar && !later('connect')) return { kind: 'connect' }
  const open = eventTypes.filter((e) => e.active && !e.detailsUnknown)
  const noAddress = addresses && open.find((e) => e.meeting === IN_PERSON && !e.address)
  if (noAddress && !later('address')) return { kind: 'address', meeting: noAddress }
  const noLink = open.find((e) => usesOwnLink(e.meeting) && !e.joinLink)
  if (noLink && !later('link')) return { kind: 'link', meeting: noLink }
  return bookings === 0 && !later('share') ? { kind: 'share' } : null
}

const KEY = 'avasara-later'
const WEEK = 7 * 86_400_000
function saved(): Partial<Record<NextStepKind, number>> { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {} } catch { return {} } }
/** "Later" hides one card for 7 days on this device. */
export const isLater = (kind: NextStepKind) => (saved()[kind] ?? 0) > Date.now()
export function putOff(kind: NextStepKind) { try { localStorage.setItem(KEY, JSON.stringify({ ...saved(), [kind]: Date.now() + WEEK })) } catch { /* storage blocked */ } }
