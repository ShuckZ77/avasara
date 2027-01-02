import { useState } from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { LocalStore } from '@/data/local-store'
import { HostAreaContext } from '@/hooks/useHostArea'
import { Meetings } from '@/pages/host/Meetings'

let store: LocalStore
vi.mock('@/data/store', () => ({ getStore: () => store }))
beforeEach(() => { localStorage.clear(); store = new LocalStore() })

async function open(version = 16) {
  await store.signIn()
  const start = await store.completeSetup({ name: 'Anita Rao', handle: 'anita', timeZone: 'Asia/Kolkata', weekly: [{ weekday: 1, start: '10:00', end: '13:00' }], firstEvent: { title: 'Maths', durationMin: 30, meeting: 'Google Meet' } })
  vi.spyOn(store, 'schema').mockResolvedValue(version)
  const Area = () => { const [host, setHost] = useState(start); return <MemoryRouter><HostAreaContext value={{ host, setHost }}><Meetings /></HostAreaContext></MemoryRouter> }
  render(<Area />)
  await act(async () => {}) // the version answer
  press('Edit Maths')
}
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const row = () => screen.getByRole('button', { name: /^Questions for guests/ })
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const preview = () => within(screen.getByRole('group', { name: 'Preview' }))
const shown = () => screen.getAllByRole('button', { name: /^Edit question/ }).map((b) => b.closest('li')!.textContent)
const saved = async () => (await store.currentHost())!.eventTypes[0].questions

it('before 0016 there is no such row', async () => {
  await open(15)
  expect(screen.queryByRole('button', { name: /^Questions for guests/ })).toBeNull()
})

it('a question is written, previewed in the real form, and saved', async () => {
  await open()
  expect(row()).toHaveTextContent('None yet')
  fireEvent.click(row())
  press('Add a question')
  expect(document.activeElement).toBe(screen.getByLabelText('Question'))
  expect(row()).toHaveTextContent('1 question')
  expect(row()).not.toHaveTextContent('fixing') // still being written
  type('Question', ' Which subject? ')
  fireEvent.change(screen.getByLabelText('Answer type'), { target: { value: 'one' } })
  type('Choice 1', 'Maths, Physics')
  fireEvent.keyDown(screen.getByLabelText('Choice 1'), { key: 'Enter' })
  expect(document.activeElement).toBe(screen.getByLabelText('Choice 2'))
  type('Choice 2', 'Chemistry')
  fireEvent.keyDown(screen.getByLabelText('Choice 2'), { key: 'Enter' })
  type('Choice 3', 'Biology')
  press('Remove choice 3')
  expect(document.activeElement).toBe(screen.getByLabelText('Choice 2'))
  fireEvent.click(screen.getByLabelText('Guests must answer'))
  expect(preview().getByRole('radio', { name: 'Maths, Physics' })).toBeDisabled()
  expect(preview().getByLabelText('Name')).toBeDisabled()
  press('Done')
  expect(shown()).toEqual([expect.stringContaining('Which subject?')])
  expect(shown()[0]).toContain('Choose one · required')
  press('Save changes')
  await waitFor(async () => expect(await saved()).toEqual([{ id: expect.stringMatching(/^[a-z]{8}$/), type: 'one', label: 'Which subject?', required: true, choices: ['Maths, Physics', 'Chemistry'] }]))
})

it('Save opens the question that needs fixing, at its mistake', async () => {
  await open()
  const save = vi.spyOn(store, 'saveEventType')
  fireEvent.click(row())
  press('Interview')
  press('Edit question 2')
  type('Question', '')
  press('Edit question 1')
  fireEvent.change(screen.getByLabelText('Answer type'), { target: { value: 'many' } })
  fireEvent.click(row())
  expect(row()).toHaveTextContent('3 questions, 2 need fixing')
  press('Save changes')
  expect(row()).toHaveAttribute('aria-expanded', 'true')
  expect(document.activeElement).toBe(screen.getByLabelText('Choice 1'))
  expect(screen.getByRole('group', { name: 'Choices' })).toHaveAccessibleDescription('Add at least two choices.')
  type('Choice 1', 'A')
  type('Choice 2', 'a')
  press('Done')
  expect(document.activeElement).toBe(screen.getByLabelText('Choice 2'))
  expect(screen.getByText('Two choices are the same.')).toBeInTheDocument()
  // Back to text: the choices wait, and are not saved.
  fireEvent.change(screen.getByLabelText('Answer type'), { target: { value: 'short' } })
  press('Save changes')
  expect(document.activeElement).toBe(screen.getByLabelText('Question'))
  expect(screen.getByLabelText('Question')).toHaveAccessibleDescription('Write the question.')
  expect(save).not.toHaveBeenCalled()
  press('Remove')
  press('Save changes')
  await waitFor(async () => expect((await saved())!.map((q) => q.choices)).toEqual([undefined, undefined]))
})

it('moves and removes, with the focus kept and a way back', async () => {
  await open()
  fireEvent.click(row())
  press('Consultant')
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Edit question 1' }))
  press('Move question 1 down')
  expect(shown()[1]).toContain('What is this about?')
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Move question 2 down' }))
  press('Move question 2 down')
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Move question 3 up' }))
  press('Edit question 3')
  press('Remove')
  expect(screen.getByText('Question removed.')).toHaveAttribute('role', 'status')
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Edit question 2' }))
  press('Undo')
  expect(shown()).toHaveLength(3)
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Edit question 3' }))
  expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
})

it('a ready-made set replaces the list, can be undone, and five is the most', async () => {
  await open()
  fireEvent.click(row())
  press('Tutor')
  expect(shown()[0]).toContain('Which class is the student in?')
  press('Use a ready-made set')
  press('Clinic')
  expect(shown()).toHaveLength(2)
  expect(screen.getByText('Clinic questions added.')).toBeInTheDocument()
  expect(screen.getByText('We left out symptoms on purpose. Ask about health in person.')).toBeInTheDocument()
  press('Undo')
  expect(shown()).toHaveLength(3)
  expect(screen.queryByText(/^We left out/)).toBeNull()
  press('Add a question'); type('Question', 'Four')
  expect(screen.getByText('Keep only what you need before the meeting.')).toBeInTheDocument()
  press('Add a question'); type('Question', 'Five')
  expect(screen.queryByRole('button', { name: 'Add a question' })).toBeNull()
  expect(screen.getByText('Five is the most. Each question is one more reason to leave.')).toBeInTheDocument()
})

it('warns about what should not be asked, and still saves', async () => {
  await open()
  fireEvent.click(row())
  press('Add a question')
  type('Question', 'Your Aadhaar number')
  expect(screen.getByText(/^Please don’t ask this here/)).toHaveAttribute('role', 'status')
  press('Save changes')
  await waitFor(async () => expect(await saved()).toHaveLength(1))
})

it('other words get another id, so an answer can never land under the wrong question', async () => {
  await open()
  fireEvent.click(row())
  press('Interview')
  press('Save changes')
  await waitFor(() => expect(screen.queryByRole('form')).toBeNull())
  const before = (await saved())!.map((q) => q.id)
  press('Edit Maths')
  fireEvent.click(row())
  press('Edit question 1')
  type('Question', 'Which job is this for?')
  press('Edit question 2')
  fireEvent.click(screen.getByLabelText('Guests must answer'))
  press('Save changes')
  await waitFor(() => expect(screen.queryByRole('form')).toBeNull())
  const after = (await saved())!
  expect(after.map((q) => before.includes(q.id))).toEqual([false, true, true])
  expect(after[1].required).toBe(true)
})
