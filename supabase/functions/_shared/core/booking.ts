// Booking re-check: never trust a time sent by the browser. Rebuild the slot from the rules and
// fresh busy times, and accept only a start that is genuinely free (docs/modules/booking-engine.md).
import { buildSlots } from './slots.ts'
import type { HiddenReason, SlotInput } from './types.ts'

const MIN = 60_000
const DAY = 86_400_000

export type BookableResult =
  | { ok: true; end: Date }
  | { ok: false; code: 'AVA-3001' | 'AVA-3005'; reason: HiddenReason | 'not_a_slot' }

/** Is `start` bookable under these rules right now? `input.from/to` are ignored (derived from start). */
export function checkBookable(input: Omit<SlotInput, 'from' | 'to'>, start: Date): BookableResult {
  const t = start.getTime()
  const { free, hidden } = buildSlots({ ...input, from: new Date(t - DAY), to: new Date(t + DAY) })
  if (free.some((s) => s.start.getTime() === t)) return { ok: true, end: new Date(t + input.rules.durationMin * MIN) }
  const why = hidden.find((h) => h.start.getTime() === t)?.reason
  // Taken by someone or something else -> 3001 ("pick another"); rules say no -> 3005.
  if (why === 'booked' || why === 'google_busy' || why === 'buffer') return { ok: false, code: 'AVA-3001', reason: why }
  return { ok: false, code: 'AVA-3005', reason: why ?? 'not_a_slot' }
}
