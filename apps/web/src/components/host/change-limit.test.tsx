import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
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
})
afterEach(cleanup)
async function open() {
  const host = await store.completeSetup({ name: 'Anita Rao', handle: 'anita', timeZone: 'Asia/Kolkata', weekly: [{ weekday: 1, start: '10:00', end: '13:00' }], firstEvent: { title: 'Maths', durationMin: 30, meeting: 'Google Meet' } })
  render(<MemoryRouter><HostAreaContext value={{ host, setHost: () => {} }}><Meetings /></HostAreaContext></MemoryRouter>)
  await act(async () => {})
}
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const limit = () => screen.queryByRole('combobox', { name: /^Guests can move or cancel until/ })

it('shows 24 hours at first, says so when closed and in the invite preview, and saves another choice', async () => {
  await open()
  press('Edit Maths')
  const rules = screen.getByRole('button', { name: /^Booking rules/ })
  expect(rules).toHaveTextContent('changes until 24 hours before')
  fireEvent.click(rules)
  expect(limit()).toHaveDisplayValue('24 hours before')
  expect(limit()).toHaveAccessibleDescription(/After this, guests can’t move\. They can still tell you they can’t come\./)
  fireEvent.change(limit()!, { target: { value: '60' } })
  expect(rules).toHaveTextContent('changes until 1 hour before')
  press(/^Message in the invite/)
  expect(screen.getByText(/Need to change it\?/)).toHaveTextContent('Reschedule or cancel up to 1 hour before.')
  const save = vi.spyOn(store, 'saveEventType')
  press('Save changes')
  await act(async () => {})
  expect(save.mock.calls[0][0].changeNoticeMin).toBe(60)
})
it('before the database has it: not there, and not in the summary', async () => {
  store.schema = async () => 15
  await open()
  press('Edit Maths')
  press(/^Booking rules/)
  expect(limit()).toBeNull()
  expect(screen.getByRole('button', { name: /^Booking rules/ })).not.toHaveTextContent('changes until')
  press(/^Message in the invite/)
  expect(screen.getByText(/Need to change it\?/)).not.toHaveTextContent('before')
})
