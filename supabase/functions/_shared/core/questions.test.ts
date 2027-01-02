import { describe, expect, it } from 'vitest'
import { asksTooMuch, checkAnswers, questionProblem, questionsFrom, questionsToSave } from './questions.ts'

const stored = [
  { id: 'aaaa', type: 'one', label: ' Class? ', required: true, choices: ['9', '10'] },
  { id: 'bbbb', type: 'many', label: 'Subjects', required: false, choices: ['Maths, A', 'Physics'] },
  { id: 'cccc', type: 'short', label: 'X', required: true },
]
const qs = questionsFrom(stored)

describe('the stored list', () => {
  it('leaves out anything that is not a usable question', () => {
    const odd = [{ id: 'cccc', type: 'short', label: 'same id again' }, { id: 'dddd', type: 'evil', label: 'x' }, null, 3, { id: 'eeee', type: 'one', label: 'one choice', choices: ['a'] }, { id: 'NO!', type: 'short', label: 'x' }]
    expect(questionsFrom([...stored, ...odd])).toEqual([{ ...stored[0], label: 'Class?' }, stored[1], stored[2]])
    for (const v of [{ a: 1 }, null, undefined, 'x']) expect(questionsFrom(v)).toEqual([])
    expect(questionsFrom(Array.from({ length: 9 }, (_, i) => ({ id: `q00${i}`, type: 'short', label: 'x' })))).toHaveLength(5)
  })
  it('says what is wrong, in the words of the editor', () => {
    const q = { id: 'aaaa', type: 'one' as const, label: 'x', required: false }
    expect(questionProblem({ ...q, label: ' ' })).toBe('Write the question.')
    expect(questionProblem({ ...q, label: 'x'.repeat(121) })).toBe('Keep the question under 120 characters.')
    expect(questionProblem({ ...q, choices: ['A', ' '] })).toBe('Add at least two choices.')
    expect(questionProblem({ ...q, choices: ['A', 'x'.repeat(61)] })).toBe('Use up to 8 choices of 60 characters.')
    expect(questionProblem({ ...q, choices: ['A', 'a'] })).toBe('Two choices are the same.')
    expect(questionProblem({ ...q, choices: ['A', 'B'] })).toBeNull()
  })
  it('a question whose words, type or choices changed gets a new id; "required" alone keeps it', () => {
    const saved = questionsToSave([{ ...qs[0], label: 'Grade?' }, { ...qs[2], required: false }], qs, () => 'nnnn')
    expect(saved.map((q) => q.id)).toEqual(['nnnn', 'cccc'])
  })
})

describe('a guest\'s answers', () => {
  it('stored as question and answer, in the host\'s order', () => {
    expect(checkAnswers(qs, { aaaa: '9', bbbb: ['Physics', 'Maths, A'], cccc: ' hi ' })).toEqual({ ok: true, answers: [{ q: 'Class?', a: '9' }, { q: 'Subjects', a: 'Maths, A, Physics' }, { q: 'X', a: 'hi' }] })
    expect(checkAnswers([], undefined)).toEqual({ ok: true, answers: [] })
  })
  it('names the first question that is missing or does not fit', () => {
    expect(checkAnswers(qs, { cccc: 'x' })).toEqual({ ok: false, id: 'aaaa', message: 'Choose one.' })
    expect(checkAnswers(qs, { aaaa: '9' })).toEqual({ ok: false, id: 'cccc', message: 'Answer this question.' })
    expect(checkAnswers(qs, { aaaa: '11', cccc: 'x' })).toEqual({ ok: false, id: 'aaaa', message: 'Choose again.' })
    expect(checkAnswers(qs, { aaaa: '9', bbbb: ['Physics', 'Physics'], cccc: 'x' })).toMatchObject({ ok: false, id: 'bbbb' }) // the same choice twice
    expect(checkAnswers(qs, { aaaa: '9', cccc: 'x'.repeat(201) })).toEqual({ ok: false, id: 'cccc', message: 'Keep this under 200 characters.' })
    expect(checkAnswers([{ ...qs[1], required: true }], {})).toMatchObject({ message: 'Choose at least one.' })
  })
  it('an answer to a question that is no longer asked', () => {
    expect(checkAnswers(qs, { aaaa: '9', cccc: 'x', zzzz: 'y' })).toMatchObject({ ok: false, id: null })
    expect(checkAnswers(qs, JSON.parse('{"__proto__":"x","aaaa":"9","cccc":"y"}'))).toMatchObject({ ok: false })
  })
  it('odd characters are cleaned before anything is measured', () => {
    const q = questionsFrom([{ id: 'aaaa', type: 'long', label: 'X', required: true }])
    expect(checkAnswers(q, { aaaa: ' a\u0000b\u0007\r\nc\td \ud83d e\ude00 😀 ' })).toEqual({ ok: true, answers: [{ q: 'X', a: 'ab\nc\td  e 😀' }] })
    expect(checkAnswers(q, { aaaa: '\u0000\u0007' })).toMatchObject({ ok: false, id: 'aaaa', message: 'Answer this question.' })
    expect(checkAnswers(q, { aaaa: 'a'.repeat(1000) + '\u0000'.repeat(50) })).toMatchObject({ ok: true })
  })
})

it('warns about things a form should not ask, and only those', () => {
  for (const t of ['What is your area PIN code?', 'Pan-India or local?', 'PAN India or PAN-INDIA?', 'Do you need flash cards?', 'Company and plan']) expect(asksTooMuch(t), t).toBe(false)
  for (const t of ['Your PAN', 'PAN card', 'your pan number', 'Credit card', 'Card number', 'UPI PIN', 'ATM pin', 'Your pin number', 'Aadhaar number', 'OTP', 'Any symptoms?', 'Password']) expect(asksTooMuch(t), t).toBe(true)
})
