// Fair-use limits: one list for the server (guard.ts enforces them) and the app (which tells people about them).
// [most attempts, seconds]. Address limits are generous on purpose: Indian mobile networks put many people behind one
// address. Guest and host limits do the precise work.
const MIN = 60
const HOUR = 3600
const DAY = 86_400

export const LIMITS = {
  slots: [[300, 10 * MIN]],
  card: [[3000, 10 * MIN]], // link previews: Cloudflare asks for everyone from one address
  book: [[30, HOUR], [100, DAY]],
  manage: [[120, 10 * MIN]],
  track: [[120, 10 * MIN], [300, DAY]],
  email: [[8, HOUR], [15, DAY]],
  host: [[60, HOUR], [200, DAY]],
  move: [[6, DAY]],
  api: [[60, MIN], [5000, DAY]], // per API key
  badKey: [[30, 10 * MIN]], // wrong keys per address
} as const satisfies Record<string, readonly (readonly [number, number])[]>
export type LimitKind = keyof typeof LIMITS

/** Meeting types per host (SQL: enforce_row_cap in 0004). */
export const MAX_MEETING_TYPES = 50

/** A host's Google connection broken this long pauses booking (owner's choice, 21 Dec 2026): long enough to see the alert,
 *  short enough that guests don't keep booking over real meetings. Cancelling still works. */
export const PAUSE_AFTER_BROKEN_MS = 48 * 3_600_000

/** Longest private note: about 150 words plus a few links. The database allows up to 2000, so this can grow without SQL. */
export const NOTE_MAX = 1000

/** What a person reads when they reach a limit: what happened, how long to wait, what they can do instead. */
export function limitMessage(kind: LimitKind, seconds: number): string {
  const wait = seconds >= DAY ? 'Try again tomorrow' : seconds >= HOUR ? 'Try again in about an hour' : seconds > MIN ? 'Try again in about 10 minutes' : 'Try again in a minute'
  switch (kind) {
    case 'email': return `This email has made a lot of bookings. ${wait}, or message the host directly.`
    case 'host': return `This page is very busy right now. ${wait}, or message the host directly.`
    case 'move': return `This booking has been moved ${LIMITS.move[0][0]} times today. ${wait}, or cancel it and pick a new time.`
    case 'book': return `There have been a lot of bookings from your network. ${wait}, or switch between Wi-Fi and mobile data.`
    case 'api': return `This API key has reached its limit (${LIMITS.api[0][0]} requests a minute, ${LIMITS.api[1][0]} a day). ${wait}.`
    default: return `That was a lot of clicks. ${wait}.`
  }
}
