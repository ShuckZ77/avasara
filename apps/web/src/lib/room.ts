import { LIMITS } from '@core/limits.ts'

/** Most bookings a host's page takes in 24 hours (the server enforces it). */
export const HOST_DAY = LIMITS.host[1][0]

/** Says where the host stands, in words that change as the day fills up. */
export function roomLine(used: number, most = HOST_DAY): string {
  const full = used / most
  if (!used) return 'All yours. Go and share that link.'
  if (full < 0.5) return 'Plenty of room left.'
  if (full < 0.8) return 'Busy day. Nice.'
  if (full < 1) return `Nearly there. At ${most}, new bookings pause for a while.`
  return 'Full for now. New guests are asked to try again tomorrow.'
}
