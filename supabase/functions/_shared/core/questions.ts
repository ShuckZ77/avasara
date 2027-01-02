// A host's own questions (up to 5 per meeting type) and a guest's answers. Shared by the editor, the booking form and the
// server, so all three agree. Hosts write event_types.questions themselves, so the server never trusts its shape.
export type QuestionType = 'short' | 'long' | 'one' | 'many'
export interface Question { id: string; type: QuestionType; label: string; required: boolean; choices?: string[] }
/** As stored with the booking: the wording the guest saw, and their answer as text. */
export interface Answer { q: string; a: string }
export type GivenAnswers = Record<string, string | string[]>

export const QUESTIONS_MAX = 5
export const LABEL_MAX = 120
export const CHOICE_MAX = 60
export const ANSWER_MAX: Record<'short' | 'long', number> = { short: 200, long: 1000 }
export const hasChoices = (t: QuestionType) => t === 'one' || t === 'many'

/** What is wrong with a question, in the words the editor shows; null when it can be saved. */
export function questionProblem(q: Question): string | null {
  const label = q.label.trim()
  if (!label) return 'Write the question.'
  if (label.length > LABEL_MAX) return `Keep the question under ${LABEL_MAX} characters.`
  if (!hasChoices(q.type)) return null
  const c = (q.choices ?? []).map((x) => x.trim()).filter(Boolean)
  if (c.length < 2) return 'Add at least two choices.'
  if (c.length > 8 || c.some((x) => x.length > CHOICE_MAX)) return `Use up to 8 choices of ${CHOICE_MAX} characters.`
  if (new Set(c.map((x) => x.toLowerCase())).size < c.length) return 'Two choices are the same.'
  return null
}

/** The stored list, tidied. Anything that is not a usable question is left out. */
export function questionsFrom(v: unknown): Question[] {
  if (!Array.isArray(v)) return []
  const out: Question[] = []
  for (const x of v as Record<string, unknown>[]) {
    if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !/^[a-z0-9]{4,12}$/.test(x.id) || out.some((o) => o.id === x.id)) continue
    if (typeof x.label !== 'string' || !['short', 'long', 'one', 'many'].includes(x.type as string)) continue
    const type = x.type as QuestionType
    const q: Question = { id: x.id, type, label: x.label.trim(), required: x.required === true }
    if (hasChoices(type)) q.choices = (Array.isArray(x.choices) ? x.choices : []).filter((c): c is string => typeof c === 'string').map((c) => c.trim()).filter(Boolean)
    if (!questionProblem(q)) out.push(q)
  }
  return out.slice(0, QUESTIONS_MAX)
}

/** For saving: trimmed, and a NEW id when the words, type or choices changed, so an answer written to the old question can
 *  never be stored under the new one (the server then answers AVA-3012 and the guest checks again). */
export function questionsToSave(now: Question[], before: Question[], newId: () => string): Question[] {
  const key = (q: Question) => JSON.stringify([q.type, q.label, q.choices ?? null])
  return now.map((q) => {
    const t: Question = { id: q.id, type: q.type, label: q.label.trim(), required: q.required, ...(hasChoices(q.type) ? { choices: (q.choices ?? []).map((c) => c.trim()).filter(Boolean) } : {}) }
    const old = before.find((b) => b.id === q.id)
    return old && key(old) !== key(t) ? { ...t, id: newId() } : t
  })
}

/** Text a person typed, safe to store: no control characters except new line and tab, and no broken half of an emoji. The
 *  database refuses some of these, and the guest would only read "Something went wrong". */
// eslint-disable-next-line no-control-regex
export const plainText = (s: string) => s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '').replace(/\p{Surrogate}/gu, '').trim()

/** The first question whose answer is missing or doesn't fit, with its message; or the answers ready to store.
 *  `unknown`: an answer to a question that is no longer asked. */
export function checkAnswers(questions: Question[], given: unknown): { ok: true; answers: Answer[] } | { ok: false; id: string | null; message: string } {
  const g = (given && typeof given === 'object' && !Array.isArray(given) ? given : {}) as Record<string, unknown>
  const answers: Answer[] = []
  for (const q of questions) {
    const v = Object.hasOwn(g, q.id) ? g[q.id] : undefined
    const text = typeof v === 'string' ? (hasChoices(q.type) ? v.trim() : plainText(v)) : ''
    const list = q.type === 'many' ? (Array.isArray(v) ? v : []) : text ? [text] : []
    const bad = (message: string) => ({ ok: false as const, id: q.id, message })
    if (!list.length) {
      if (q.required) return bad(q.type === 'one' ? 'Choose one.' : q.type === 'many' ? 'Choose at least one.' : 'Answer this question.')
      continue
    }
    if (hasChoices(q.type)) {
      if (list.some((c) => typeof c !== 'string' || !q.choices!.includes(c)) || new Set(list).size < list.length) return bad('Choose again.')
      answers.push({ q: q.label, a: q.type === 'many' ? q.choices!.filter((c) => list.includes(c)).join(', ') : list[0] as string })
    } else {
      const most = ANSWER_MAX[q.type as 'short' | 'long']
      if ((list[0] as string).length > most) return bad(`Keep this under ${most} characters.`)
      answers.push({ q: q.label, a: list[0] as string })
    }
  }
  if (Object.keys(g).some((id) => !questions.some((q) => q.id === id))) return { ok: false, id: null, message: '' }
  return { ok: true, answers }
}

/** "Question: answer", one per line, for the invite and the sheet. Plain text: whoever shows it must escape it. */
export const answersText = (answers: Answer[] | null | undefined) => (answers ?? []).map(({ q, a }) => (/[?:.!]$/.test(q) ? `${q} ${a}` : `${q}: ${a}`)).join('\n')

/** Things a booking form should not ask about (whole words only). Warns the host; never blocks. A PIN code (the postal
 *  one), "pan-India" and flash cards are fine. */
export const asksTooMuch = (text: string) =>
  /\b(health|symptoms?|medicines?|aadhaar|aadhar|passport|cvv|otp|passwords?|pan (card|number|no)|(credit|debit|atm) cards?|card (number|no)|(atm|upi|card) pin|pin number)\b/i.test(text)
  || /\bPAN\b(?![- ]?(I|i)ndia|[- ]?INDIA)/.test(text)
