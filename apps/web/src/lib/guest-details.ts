// What a guest types on the booking page, and the checks before it is sent (the server checks again).
import { linkInName } from '@core/model.ts'
import { checkAnswers, type GivenAnswers, type Question } from '@core/questions.ts'

export interface Details { name: string; email: string; phone: string; notes: string; /** To the host's own questions. Kept when the time changes. */ answers: GivenAnswers }
export type DetailErrors = Partial<Record<Exclude<keyof Details, 'answers'>, string>> & { /** By question. */ answers?: Record<string, string> }

/** Country calling code guess from the time zone (India first; others left blank for the guest). */
export const phonePrefix = (tz: string) => (tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta' ? '+91 ' : '')

/** What is wrong, by field, in the words shown under it. `hostName`: the first name. */
export function detailProblems(d: Details, { byPhone, hostName, tz, questions = [] }: { byPhone: boolean; hostName: string; tz: string; questions?: Question[] }): DetailErrors {
  const e: DetailErrors = {}
  if (d.name.trim().length < 2) e.name = 'Enter your name.'
  else if (linkInName(d.name)) e.name = 'Enter your name without a link.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email.trim())) e.email = 'Enter an email like name@example.com.'
  const digits = d.phone.replace(/\D/g, '')
  const typed = digits.length > 0 && digits.length !== phonePrefix(tz).replace(/\D/g, '').length
  if (byPhone && !typed) e.phone = `Enter the number ${hostName} should call.`
  else if (typed && (digits.length < 7 || digits.length > 15)) e.phone = 'Enter a phone number with 7 to 15 digits' + (byPhone ? '.' : ', or leave it empty.')
  const answers: Record<string, string> = {}
  for (const q of questions) {
    const wrong = answerProblem(q, d.answers)
    if (wrong) answers[q.id] = wrong
  }
  if (Object.keys(answers).length) e.answers = answers
  return e
}

/** The mistakes still to show after a change: a field the guest has just changed is not wrong until they confirm again. */
export function stillWrong(e: DetailErrors, before: Details, now: Details): DetailErrors {
  const { answers, ...fields } = e
  const left: DetailErrors = Object.fromEntries(Object.entries(fields).filter(([k]) => before[k as keyof Details] === now[k as keyof Details]))
  const wrong = Object.entries(answers ?? {}).filter(([id]) => before.answers[id] === now.answers[id])
  return wrong.length ? { ...left, answers: Object.fromEntries(wrong) } : left
}

export function answerProblem(q: Question, given: GivenAnswers): string | null {
  const r = checkAnswers([q], answersTo([q], given))
  return r.ok ? null : r.message
}

/** Only what answers these questions: the guest may have answered others before choosing this meeting, or before the host
 *  changed them. */
export const answersTo = (questions: Question[], given: GivenAnswers): GivenAnswers =>
  Object.fromEntries(questions.filter((q) => given[q.id]?.length).map((q) => [q.id, given[q.id]]))

/** The field to go to: the first one in the form with a mistake. */
export function firstWrong({ answers, ...e }: DetailErrors): string {
  const [field] = Object.keys(e)
  return field ? `f-${field}` : `q-${Object.keys(answers ?? {})[0]}`
}

const TYPOS: Record<string, string> = {
  'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.con': 'gmail.com',
  'yaho.com': 'yahoo.com', 'yahooo.com': 'yahoo.com', 'hotmial.com': 'hotmail.com', 'outlok.com': 'outlook.com',
}
/** The address they probably meant, for a few common slips. Only ever offered: the odd one may be real. */
export function emailFix(email: string): string | null {
  const [name, domain, ...more] = email.trim().split('@')
  const right = name && !more.length && domain && Object.hasOwn(TYPOS, domain.toLowerCase()) ? TYPOS[domain.toLowerCase()] : null
  return right && `${name}@${right}`
}
