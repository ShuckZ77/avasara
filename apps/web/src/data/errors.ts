// User-facing messages for AVA- codes (docs/errors.md). Shared by every DataStore adapter.
import { AvasaraError } from '@core/model.ts'

export const MESSAGES: Record<string, string> = {
  'AVA-1001': 'Please sign in again.',
  'AVA-1005': "Sign-in didn't finish. Try again.",
  'AVA-2001': "This booking link doesn't exist.",
  'AVA-2002': "This meeting type isn't available.",
  'AVA-2004': 'That link name is taken. Try another.',
  'AVA-2005': 'Check the details and try again.',
  'AVA-2006': 'Keep at least one active meeting type.',
  'AVA-2007': 'That booking was not found.',
  'AVA-2008': 'Cancel your meetings that are not over first, or wait until they are over.',
  'AVA-3001': 'Someone just took that time. Pick another.',
  'AVA-3004': 'Too many attempts. Try again later.',
  'AVA-3005': "That time can't be booked anymore.",
  'AVA-3006': "This booking link isn't valid. Check the link in your confirmation.",
  'AVA-3007': 'This booking was cancelled.',
  'AVA-3008': "We couldn't check that you're human. Try again, or use another browser if it keeps happening.",
  'AVA-3009': "Booking is paused for now: the host's calendar needs reconnecting. Please try again later.",
  'AVA-3010': "This meeting has already started, so it can't be moved or cancelled here. Contact the host instead.",
  'AVA-3011': "It's too late to change this booking here. Contact the host.",
  'AVA-3012': 'The questions changed. Check your answers and confirm again.',
  'AVA-3013': 'This host asks guests to sign in with Google. Sign in and confirm again.',
  'AVA-9001': 'Something went wrong. Try again.',
  'AVA-9003': "Can't reach Avasara. Check your connection and try again.",
}

export const avaError = (code: string) => new AvasaraError(code, MESSAGES[code] ?? MESSAGES['AVA-9001'])
export const fail = (code: string): never => { throw avaError(code) }

/** No answer, or a broken one: nothing is known about what happened. */
export const noAnswer = (e: unknown) => !(e instanceof AvasaraError) || e.code === 'AVA-9003' || e.code === 'AVA-9001'

/** The user-facing message for any failure (AVA codes keep theirs; anything else is the generic one). */
export const messageOf = (err: unknown) => (err instanceof AvasaraError ? err.message : MESSAGES['AVA-9001'])
