// The host's own questions, from the guest's side: the form, a list that changes while they type, and their private page.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AvasaraError, type EventType } from '@core/model.ts'
import type { Question } from '@core/questions.ts'
import { LocalStore } from '@/data/local-store'
import { setStore } from '@/data/store'
import * as analytics from '@/lib/analytics'
import { BookingPage } from './BookingPage'
import { ManageBooking } from './ManageBooking'

const NOW = new Date('2027-01-04T02:30:00Z')
const SCRIPT = '<img src=x onerror=alert(1)>'
const level: Question = { id: 'aaaa', type: 'one', label: 'Which class?', required: true, choices: ['9', '10'] }
const days: Question = { id: 'bbbb', type: 'many', label: 'Which days?', required: false, choices: ['Maths, Physics', 'Tuesday'] }
const topic: Question = { id: 'cccc', type: 'short', label: SCRIPT, required: true }
const list: Question = { id: 'dddd', type: 'one', label: 'Which city?', required: false, choices: ['A', 'B', 'C', 'D', 'E', 'F'] }

let store: LocalStore, type: EventType
async function open(questions: Question[]) {
  type = (await store.saveEventType({ ...type, questions })).eventTypes[0]
  const view = render(<MemoryRouter initialEntries={['/u/anita']}><Routes><Route path="/u/:handle" element={<BookingPage now={NOW} />} /></Routes></MemoryRouter>)
  fireEvent.click((await screen.findAllByRole('button', { name: /^12:00/ }))[0])
  fireEvent.click(screen.getByRole('button', { name: /^Continue/ }))
  return view
}
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const confirm = () => fireEvent.click(screen.getByRole('button', { name: 'Confirm booking' }))
function person() { fill('Name', 'Rahul Verma'); fill('Email', 'rahul@example.com') }

beforeEach(async () => {
  localStorage.clear()
  localStorage.setItem('avasara-guest-tz', 'Asia/Kolkata')
  store = new LocalStore({ now: () => NOW })
  setStore(store)
  await store.signIn()
  type = (await store.completeSetup({ name: 'Anita Rao', handle: 'anita', timeZone: 'Asia/Kolkata', weekly: [{ weekday: 1, start: '12:00', end: '15:00' }], firstEvent: { title: 'Demo class', durationMin: 30, meeting: 'Google Meet' } })).eventTypes[0]
})
afterEach(() => { setStore(null); vi.restoreAllMocks() })

it('without questions the form is what it was: no link, no line, the note box open', async () => {
  const { container } = await open([])
  expect([...container.querySelectorAll('form input, form textarea, form select, form button')].map((x) => x.id || x.textContent?.trim())).toEqual(['Change time', 'f-name', 'f-email', 'f-phone', 'f-notes', 'Confirm booking'])
  expect(container.textContent).not.toMatch(/Add a note|passwords/)
})

it('asks, points at the first missing one without telling analytics more than "question", and stores the answers', async () => {
  const track = vi.spyOn(analytics, 'track')
  const create = vi.spyOn(store, 'createBooking')
  const { container } = await open([level, days, topic, list])
  person()
  confirm()
  expect(screen.getByText('Choose one.')).toBeInTheDocument()
  expect(screen.getByText('Answer this question.')).toBeInTheDocument()
  expect(document.activeElement).toBe(screen.getByRole('radio', { name: '9' }))
  expect(screen.getByRole('radiogroup', { name: 'Which class?' })).toBeInvalid()
  expect(screen.getByRole('radiogroup', { name: 'Which class?' })).toHaveAccessibleDescription('Choose one.')
  expect(track).toHaveBeenCalledWith('details_invalid', { fields: ['question'] })
  expect(create).not.toHaveBeenCalled()
  // The wording is text, never markup.
  expect(screen.getByLabelText(SCRIPT)).toBeInTheDocument()
  expect(container.querySelector('form img')).toBeNull()

  fireEvent.click(screen.getByRole('radio', { name: '10' }))
  expect(screen.queryByText('Choose one.')).toBeNull() // put right
  const box = within(screen.getByRole('group', { name: 'Which days? (optional)' }))
  fireEvent.click(box.getByRole('checkbox', { name: 'Tuesday' }))
  fireEvent.click(box.getByRole('checkbox', { name: 'Maths, Physics' }))
  fill(SCRIPT, 'Algebra')
  expect(screen.getByRole('combobox', { name: 'Which city? (optional)' })).toBeInTheDocument()
  // Another look at the times keeps everything.
  fireEvent.click(screen.getByRole('button', { name: 'Change time' }))
  fireEvent.click(await screen.findByRole('button', { name: /^Continue/ }))
  expect(screen.getByLabelText(SCRIPT)).toHaveValue('Algebra')
  expect(screen.getByRole('radio', { name: '10' })).toBeChecked()
  confirm()
  expect(await screen.findByRole('heading', { name: "You're booked" })).toBeInTheDocument()
  expect((await store.listMyBookings())[0].answers).toEqual([{ q: 'Which class?', a: '10' }, { q: 'Which days?', a: 'Maths, Physics, Tuesday' }, { q: SCRIPT, a: 'Algebra' }])
})

it('the note waits behind a link; an optional choice can be taken back; the last 100 characters are counted', async () => {
  await open([{ ...level, required: false }, { ...topic, label: 'Topic' }])
  expect(screen.queryByRole('textbox', { name: /^Anything to share/ })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Add a note' }))
  expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Anything to share before the meeting? (optional)' }))
  // Back from the times with a note, then emptied: the box stays while they write.
  const note = () => screen.getByRole('textbox', { name: /^Anything to share/ })
  fireEvent.change(note(), { target: { value: 'Hi' } })
  fireEvent.click(screen.getByRole('button', { name: 'Change time' }))
  fireEvent.click(await screen.findByRole('button', { name: /^Continue/ }))
  fireEvent.change(note(), { target: { value: '' } })
  expect(note()).toHaveValue('')
  const nine = screen.getByRole('radio', { name: '9' })
  fireEvent.click(nine)
  expect(nine).toBeChecked()
  fireEvent.click(nine)
  expect(nine).not.toBeChecked()
  fill('Topic', 'x'.repeat(99))
  expect(screen.queryByText(/ left$/)).toBeNull()
  fill('Topic', 'x'.repeat(150))
  expect(screen.getByLabelText('Topic')).toHaveAccessibleDescription('50 left')
  expect(screen.getByText(/^Please don’t share passwords/)).toBeInTheDocument()
})

it('the host changes the questions meanwhile: the guest stays, keeps what still fits, and confirms again', async () => {
  await open([level, { ...topic, label: 'Topic' }])
  person()
  fireEvent.click(screen.getByRole('radio', { name: '9' }))
  fill('Topic', 'Algebra')
  await store.saveEventType({ ...type, questions: [level, { ...topic, id: 'nnnn', label: 'Chapter' }] })
  confirm()
  const alert = await screen.findByText('Anita just changed the questions. Please check them and confirm again.')
  await waitFor(() => expect(document.activeElement).toBe(alert))
  expect(screen.getByLabelText('Name')).toHaveValue('Rahul Verma')
  expect(screen.getByRole('radio', { name: '9' })).toBeChecked()
  expect(screen.getByLabelText('Chapter')).toHaveValue('')
  fill('Chapter', 'Two')
  confirm()
  expect(await screen.findByRole('heading', { name: "You're booked" })).toBeInTheDocument()
  expect((await store.listMyBookings())[0].answers).toEqual([{ q: 'Which class?', a: '9' }, { q: 'Chapter', a: 'Two' }])
})

it('changed questions that could not be loaded: says so, and nothing typed is lost', async () => {
  await open([level])
  person()
  fireEvent.click(screen.getByRole('radio', { name: '9' }))
  await store.saveEventType({ ...type, questions: [{ ...level, id: 'nnnn' }] })
  vi.spyOn(store, 'getPublicHost').mockRejectedValueOnce(new AvasaraError('AVA-9003', "Can't reach Avasara. Check your connection and try again."))
  confirm()
  expect(await screen.findByText(/^Can't reach Avasara/)).toBeInTheDocument()
  expect(screen.getByLabelText('Name')).toHaveValue('Rahul Verma')
})

it('a slip in the email is offered a fix after leaving the field, never while typing and never as a must', async () => {
  await open([])
  const email = screen.getByLabelText('Email')
  fireEvent.change(email, { target: { value: 'rahul@gmail.co' } })
  expect(screen.queryByText(/^Did you mean/)).toBeNull()
  fireEvent.blur(email)
  expect(screen.getByRole('status')).toHaveTextContent('Did you mean rahul@gmail.com? Use this')
  fireEvent.click(screen.getByRole('button', { name: 'Use this' }))
  expect(email).toHaveValue('rahul@gmail.com')
  expect(document.activeElement).toBe(email)
  expect(screen.queryByText(/^Did you mean/)).toBeNull()
  fireEvent.change(email, { target: { value: 'rahul@gmail.co' } })
  fill('Name', 'Rahul Verma')
  confirm() // straight from the field: asked once, and nothing is booked yet
  expect(screen.getByRole('status')).toHaveTextContent('Did you mean rahul@gmail.com? Use this or confirm again if yours is right.')
  expect(document.activeElement).toBe(email)
  expect(screen.queryByText('Booking…')).toBeNull()
  confirm()
  expect(await screen.findByRole('heading', { name: "You're booked" })).toBeInTheDocument()
})

it('a mistake goes away as soon as its own field is changed; the others stay', async () => {
  await open([level])
  confirm()
  fill('Name', 'Rahul Verma')
  expect(screen.queryByText('Enter your name.')).toBeNull()
  expect(screen.getByText('Enter an email like name@example.com.')).toBeInTheDocument()
  expect(screen.getByText('Choose one.')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('radio', { name: '9' }))
  expect(screen.queryByText('Choose one.')).toBeNull()
  fill('Email', 'rahul@gmial.com')
  fireEvent.blur(screen.getByLabelText('Email'))
  expect(screen.getByRole('status')).toHaveTextContent('Did you mean rahul@gmail.com?')
})

it('the private page shows the guest their own answers, closed', async () => {
  await store.saveEventType({ ...type, questions: [{ ...topic, label: 'Topic' }] })
  const r = await store.createBooking({ handle: 'anita', eventSlug: type.slug, start: new Date('2027-01-04T06:30:00Z'), guest: { name: 'Rahul', email: 'r@x.io', answers: { cccc: SCRIPT } } })
  const { container } = render(<MemoryRouter initialEntries={[`/b/${r.id}/${r.cancelToken}`]}><Routes><Route path="/b/:id/:token" element={<ManageBooking />} /></Routes></MemoryRouter>)
  const head = await screen.findByText('Your answers')
  expect(head.closest('details')).not.toHaveAttribute('open')
  await act(async () => fireEvent.click(head))
  expect(screen.getByText(SCRIPT)).toBeInTheDocument()
  expect(container.querySelector('dl img')).toBeNull()
  expect(screen.getByText('To change an answer, tell Anita.')).toBeInTheDocument()
})
