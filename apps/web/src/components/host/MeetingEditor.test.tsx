import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LocalStore } from '@/data/local-store'
import { HostAreaContext } from '@/hooks/useHostArea'
import { Meetings } from '@/pages/host/Meetings'

let store: LocalStore
vi.mock('@/data/store', () => ({ getStore: () => store }))
beforeEach(async () => {
  localStorage.clear()
  store = new LocalStore()
  await store.signIn()
  await store.completeSetup({ name: 'Anita Rao', handle: 'anita', timeZone: 'Asia/Kolkata', weekly: [{ weekday: 1, start: '10:00', end: '13:00' }], firstEvent: { title: 'Maths', durationMin: 30, meeting: 'Google Meet' } })
  const host = await store.saveEventType({ title: 'Physics', durationMin: 30, meeting: 'Google Meet', active: true, inviteNote: 'Bring your book.' })
  render(<MemoryRouter><HostAreaContext value={{ host, setHost: () => {} }}><Meetings /></HostAreaContext></MemoryRouter>)
  await act(async () => {}) // the version answer
})
afterEach(cleanup)
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const row = (name: RegExp) => screen.getByRole('button', { name })
const form = () => screen.queryByRole('form')

it('opens at its heading, with the rarer settings closed and summed up', () => {
  press('Edit Physics')
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Edit meeting type' }))
  expect(row(/^Message in the invite/)).toHaveTextContent('Bring your book.')
  expect(row(/^Booking rules/)).toHaveTextContent('2 hours notice, 60 days ahead')
  for (const r of [/^Message in the invite/, /^Booking rules/]) expect(row(r)).toHaveAttribute('aria-expanded', 'false')
  expect(screen.queryByRole('combobox', { name: 'Minimum notice' })).toBeNull() // hidden
  press(/^Booking rules/)
  fireEvent.change(screen.getByRole('combobox', { name: 'Minimum notice' }), { target: { value: '0' } })
  press(/^Message in the invite/)
  fireEvent.change(screen.getByRole('textbox', { name: /^Your message/ }), { target: { value: '' } })
  // Both stay open, and both say what they are now.
  expect(row(/^Booking rules/)).toHaveAttribute('aria-expanded', 'true')
  expect(row(/^Booking rules/)).toHaveTextContent('No notice, 60 days ahead')
  expect(row(/^Message in the invite/)).toHaveTextContent('Standard invite')
})

it('a mistake inside a closed row opens that row', () => {
  press('Edit Maths')
  press(/^Booking rules/)
  fireEvent.change(screen.getByLabelText(/^Most per day/), { target: { value: '500' } })
  press(/^Booking rules/)
  expect(row(/^Booking rules/)).toHaveAttribute('aria-expanded', 'false')
  const save = vi.spyOn(store, 'saveEventType')
  press('Save changes')
  expect(row(/^Booking rules/)).toHaveAttribute('aria-expanded', 'true')
  expect(save).not.toHaveBeenCalled()
})

it('asks before changes are thrown away, and only then', async () => {
  press('Edit Maths')
  press('Don’t save')
  await waitFor(() => expect(form()).toBeNull())
  press('Edit Maths')
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Maths 2' } })
  press('Don’t save')
  fireEvent.click(await screen.findByRole('button', { name: 'Keep editing' }))
  expect(screen.getByLabelText('Name')).toHaveValue('Maths 2')
  // Another meeting's Edit would throw them away too.
  press('Edit Physics')
  fireEvent.click(await screen.findByRole('button', { name: 'Leave' }))
  await waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue('Physics'))
  // The same meeting again: nothing is lost, nothing is asked.
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Physics 2' } })
  press('Edit Physics')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByLabelText('Name')).toHaveValue('Physics 2')
})

it('without a name, saving says so and goes to the name', () => {
  press('Edit Physics')
  const name = screen.getByLabelText('Name')
  fireEvent.change(name, { target: { value: '  ' } })
  const save = vi.spyOn(store, 'saveEventType')
  press('Save changes')
  expect(save).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(name)
  expect(screen.getByRole('alert')).toHaveTextContent('Give the meeting a name.')
  fireEvent.change(name, { target: { value: 'Chemistry' } })
  expect(screen.queryByText('Give the meeting a name.')).toBeNull()
})
