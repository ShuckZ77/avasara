import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import { AvasaraError } from '@core/model.ts'
import { BusyCalendars } from './BusyCalendars'

const code = vi.hoisted(() => vi.fn())
vi.mock('@/lib/google-identity', async (real) => ({ ...await real<object>(), loadGoogleIdentity: async () => ({}), requestCalendarCode: code }))
const listCalendars = vi.fn(), saveBusyCalendars = vi.fn()
vi.mock('@/data/store', () => ({ getStore: () => ({ kind: 'supabase', listCalendars, saveBusyCalendars }) }))

const Card = ({ start = 0 }) => { const [n, setN] = useState(start); return <BusyCalendars count={n} email="anita@gmail.com" onCount={setN} /> }
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
beforeEach(() => {
  code.mockReset().mockResolvedValue('code-1')
  listCalendars.mockReset().mockResolvedValue({ calendars: [{ id: 'fam', name: 'Family', own: true }, { id: 'mum', name: 'Mum', own: false }], chosen: ['fam'], account: 'anita@gmail.com' })
  saveBusyCalendars.mockReset().mockImplementation(async (ids: string[]) => ids.length)
})

test('choose, tick, save: Google is asked only for the list, with the connected account offered first', async () => {
  render(<Card start={1} />)
  expect(screen.getByText(/Your main calendar and 1 more/)).toBeInTheDocument()
  press('Change calendars')
  expect(await screen.findByLabelText('Family')).toBeChecked()
  expect(code.mock.calls[0][1]).toBe('openid email https://www.googleapis.com/auth/calendar.calendarlist.readonly')
  expect(code.mock.calls[0][3]).toBe('anita@gmail.com')
  fireEvent.click(screen.getByLabelText(/Mum/))
  press('Save')
  expect(await screen.findByText(/and 2 more/)).toBeInTheDocument()
  expect(saveBusyCalendars).toHaveBeenCalledWith(['fam', 'mum'], 'anita@gmail.com')
  expect(screen.getByText('Saved.')).toBeInTheDocument()
})
test('back to the main calendar only, without opening Google', async () => {
  render(<Card start={2} />)
  press('Only my main calendar')
  await waitFor(() => expect(screen.queryByText(/2 more/)).toBeNull())
  expect(saveBusyCalendars).toHaveBeenCalledWith([], null)
  expect(code).not.toHaveBeenCalled()
})
test('Google window closed: nothing is said; another account or no permission: why', async () => {
  render(<Card />)
  code.mockRejectedValueOnce(new Error('popup_closed'))
  press('Add another calendar')
  await waitFor(() => expect(screen.getByRole('button', { name: 'Add another calendar' })).toBeEnabled())
  expect(screen.queryByRole('alert')).toBeNull()
  code.mockRejectedValueOnce(new Error('access_denied'))
  press('Add another calendar')
  expect(await screen.findByRole('alert')).toHaveTextContent('did not share the list')
  listCalendars.mockRejectedValueOnce(new AvasaraError('AVA-1010', 'That was another Google account.'))
  press('Add another calendar')
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('another Google account'))
})
test('no other calendar: says how to get one', async () => {
  listCalendars.mockResolvedValue({ calendars: [], chosen: [] })
  render(<Card />)
  press('Add another calendar')
  expect(await screen.findByText(/no other calendar/)).toBeInTheDocument()
  press('Close')
  expect(screen.getByRole('button', { name: 'Add another calendar' })).toBeInTheDocument()
})
