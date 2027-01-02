import { expect, it } from 'vitest'
import type { Question } from '@core/questions.ts'
import { answersTo, detailProblems, emailFix, firstWrong } from './guest-details'

it('offers the address they probably meant, for the known slips only', () => {
  for (const d of ['gmial.com', 'gmai.com', 'gamil.com', 'gmail.co', 'gmail.con', 'GMIAL.com']) expect(emailFix(` rahul@${d} `), d).toBe('rahul@gmail.com')
  for (const d of ['yaho.com', 'yahooo.com']) expect(emailFix(`r@${d}`), d).toBe('r@yahoo.com')
  expect(emailFix('r@hotmial.com')).toBe('r@hotmail.com')
  expect(emailFix('r@outlok.com')).toBe('r@outlook.com')
  for (const e of ['r@gmail.com', 'r@gmail.co.in', 'r@example.com', 'gmial.com', '@gmial.com', 'r@x@gmial.com', 'r@constructor', '']) expect(emailFix(e), e).toBeNull()
})

const questions: Question[] = [{ id: 'aaaa', type: 'one', label: 'Class?', required: true, choices: ['9', '10'] }, { id: 'bbbb', type: 'short', label: 'Topic', required: true }, { id: 'cccc', type: 'many', label: 'Days', required: false, choices: ['Mon', 'Tue'] }]
const details = { name: 'Rahul', email: 'r@x.io', phone: '', notes: '', answers: {} }
const about = { byPhone: false, hostName: 'Anita', tz: 'Asia/Kolkata', questions }

it('every question with a mistake is named, and the first field in the form gets the focus', () => {
  const e = detailProblems(details, about)
  expect(e).toEqual({ answers: { aaaa: 'Choose one.', bbbb: 'Answer this question.' } })
  expect(firstWrong(e)).toBe('q-aaaa')
  expect(firstWrong(detailProblems({ ...details, email: '' }, about))).toBe('f-email')
  expect(detailProblems({ ...details, answers: { aaaa: '9', bbbb: 'x', cccc: [], gone: 'y' } }, about)).toEqual({})
})

it('only answers to the questions asked now are sent, and nothing that is empty', () => {
  expect(answersTo(questions, { aaaa: '9', bbbb: '', cccc: [], gone: 'x' })).toEqual({ aaaa: '9' })
})
