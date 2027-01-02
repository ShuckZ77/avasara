// What a guest types on the booking page, and the checks before it is sent (the server checks again).
import { linkInName } from '@core/model.ts'

export interface Details { name: string; email: string; phone: string; notes: string }
export type DetailErrors = Partial<Record<keyof Details, string>>

/** Country calling code guess from the time zone (India first; others left blank for the guest). */
export const phonePrefix = (tz: string) => (tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta' ? '+91 ' : '')

/** What is wrong, by field, in the words shown under it. `hostName`: the first name. */
export function detailProblems(d: Details, { byPhone, hostName, tz }: { byPhone: boolean; hostName: string; tz: string }): DetailErrors {
  const e: DetailErrors = {}
  if (d.name.trim().length < 2) e.name = 'Enter your name.'
  else if (linkInName(d.name)) e.name = 'Enter your name without a link.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email.trim())) e.email = 'Enter an email like name@example.com.'
  const digits = d.phone.replace(/\D/g, '')
  const typed = digits.length > 0 && digits.length !== phonePrefix(tz).replace(/\D/g, '').length
  if (byPhone && !typed) e.phone = `Enter the number ${hostName} should call.`
  else if (typed && (digits.length < 7 || digits.length > 15)) e.phone = 'Enter a phone number with 7 to 15 digits' + (byPhone ? '.' : ', or leave it empty.')
  return e
}
