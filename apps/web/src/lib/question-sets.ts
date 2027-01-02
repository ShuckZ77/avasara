// For the question builder in the meeting editor: ready-made questions (everything stays editable after) and small helpers.
import { questionProblem, type Question } from '@core/questions.ts'

/** A new question's id. The server takes 4 to 12 small letters and digits (core/questions.ts). */
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => 'abcdefghijklmnopqrstuvwxyz'[b % 26]).join('')

/** What is wrong with the words of the question itself, not its choices. */
export const labelProblem = (q: Question) => questionProblem({ ...q, type: 'short' })

/** The id of the field to correct, in the question that is open (QuestionBuilder.tsx). */
export function problemField(q: Question): string {
  const c = (q.choices ?? []).map((x) => x.trim().toLowerCase())
  return labelProblem(q) ? 'qb-label' : `qb-choice-${Math.max(0, c.findIndex((x, i) => !x || c.indexOf(x) < i))}`
}

type Draft = Omit<Question, 'id'>
const one = (label: string, ...choices: string[]): Draft => ({ type: 'one', label, required: true, choices })
const short = (label: string, required = false): Draft => ({ type: 'short', label, required })
const long = (label: string): Draft => ({ type: 'long', label, required: false })

export const QUESTION_SETS: Record<string, Draft[]> = {
  Tutor: [one('Which class is the student in?', '6 to 8', '9', '10', '11', '12', 'Other'), short('Which subject?', true), long('What should we start with?')],
  Consultant: [one('What is this about?', 'New work', 'Advice', 'Follow-up'), short('Your company or website'), long('What would make this call useful?')],
  // No symptoms here on purpose.
  Clinic: [one('Have you visited before?', 'First visit', 'Follow-up'), one('Who is the visit for?', 'Me', 'My child', 'Someone else')],
  Interview: [short('Which role is this for?', true), short('Link to your CV or profile'), short('When could you start?')],
}
