import { useState } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { HostAccount } from '@core/model.ts'
import type { WeeklyHours } from '@core/types.ts'
import { LocalStore } from '@/data/local-store'
import { HostAreaContext } from '@/hooks/useHostArea'
import { Hours } from './Hours'

let store: LocalStore
vi.mock('@/data/store', () => ({ getStore: () => store }))
beforeEach(async () => {
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-04T03:30:00Z') }) // Monday, 9:00 in Kolkata
  store = new LocalStore()
  await store.signIn()
})
afterEach(() => { cleanup(); vi.useRealTimers() })

const range = (weekday: number, start: string, end: string): WeeklyHours => ({ weekday, start, end })
function Page({ first }: { first: HostAccount }) {
  const [host, setHost] = useState(first)
  return <MemoryRouter><HostAreaContext value={{ host, setHost }}><Hours /></HostAreaContext></MemoryRouter>
}
async function open(weekly: WeeklyHours[]) {
  await store.completeSetup({ name: 'Anita Rao', handle: 'anita', timeZone: 'Asia/Kolkata', weekly, firstEvent: { title: 'Maths', durationMin: 30, meeting: 'Google Meet' } })
  render(<Page first={(await store.currentHost())!} />)
}
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name })
const time = (name: string) => screen.getByRole<HTMLSelectElement>('combobox', { name })
const pick = (name: string, value: string) => fireEvent.change(time(name), { target: { value } })
const saved = async () => (await store.currentHost())!.availability.weekly

it('a saved second range survives a change elsewhere', async () => {
  await open([range(1, '09:00', '12:00'), range(1, '17:00', '20:00'), range(2, '09:00', '17:00')])
  expect(time('Monday, second hours, start').value).toBe('17:00')
  pick('Tuesday, first hours, end', '18:00')
  fireEvent.click(button('Save hours'))
  await screen.findByText('Saved')
  expect(await saved()).toEqual([range(1, '09:00', '12:00'), range(1, '17:00', '20:00'), range(2, '09:00', '18:00')])
})

it('adds a second range after the first, and removes it; the focus follows', async () => {
  await open([range(1, '09:00', '12:00')])
  fireEvent.click(button('Add more hours on Monday'))
  expect(document.activeElement).toBe(time('Monday, second hours, start'))
  expect([time('Monday, second hours, start').value, time('Monday, second hours, end').value]).toEqual(['13:00', '15:00'])
  expect(screen.queryByRole('button', { name: 'Add more hours on Monday' })).toBeNull() // two is enough
  fireEvent.click(button(/^Remove Monday 1:00.PM to 3:00.PM$/i))
  expect(screen.queryByRole('combobox', { name: 'Monday, second hours, start' })).toBeNull()
  expect(document.activeElement).toBe(button('Add more hours on Monday'))
  expect(screen.queryByRole('button', { name: /^Remove Monday/ })).toBeNull() // the last one goes with the checkbox
})

it('no second range after 10 PM', async () => {
  await open([range(1, '09:00', '22:00'), range(2, '09:00', '21:30')])
  expect(screen.queryByRole('button', { name: 'Add more hours on Monday' })).toBeNull()
  expect(button('Add more hours on Tuesday')).toBeInTheDocument()
})

it('three saved ranges are all shown and can be removed', async () => {
  await open([range(1, '09:00', '10:00'), range(1, '12:00', '13:00'), range(1, '17:00', '18:00')])
  expect(time('Monday, third hours, start').value).toBe('17:00')
  expect(screen.getAllByRole('button', { name: /^Remove Monday/ })).toHaveLength(3)
  expect(screen.queryByRole('button', { name: 'Add more hours on Monday' })).toBeNull()
  fireEvent.click(button(/^Remove Monday 12:00/))
  fireEvent.click(button('Save hours'))
  await screen.findByText('Saved')
  expect(await saved()).toEqual([range(1, '09:00', '10:00'), range(1, '17:00', '18:00')])
})

it('overlapping hours cannot be saved; touching ones can; the morning is first after saving', async () => {
  await open([range(1, '17:00', '20:00')])
  fireEvent.click(button('Add more hours on Monday'))
  pick('Monday, second hours, start', '09:00')
  pick('Monday, second hours, end', '18:00')
  expect(screen.getByRole('alert')).toHaveTextContent(/^These hours overlap\. Start the second after 6:00.PM\.$/i)
  expect(time('Monday, first hours, start')).toHaveAttribute('aria-invalid', 'true') // the one that starts later
  expect(button('Save hours').disabled).toBe(true)
  pick('Monday, second hours, end', '17:00')
  expect(screen.queryByRole('alert')).toBeNull()
  fireEvent.click(button('Save hours'))
  await screen.findByText('Saved')
  expect(await saved()).toEqual([range(1, '09:00', '17:00'), range(1, '17:00', '20:00')])
  expect(time('Monday, first hours, start').value).toBe('09:00')
  expect(screen.queryByRole('button', { name: 'Undo changes' })).toBeNull()
})

it('copies the day last changed to all open days, with undo', async () => {
  await open([range(1, '09:00', '17:00'), range(2, '09:00', '17:00'), range(6, '10:00', '12:00')])
  expect(screen.queryByRole('button', { name: /^Copy/ })).toBeNull()
  pick('Monday, first hours, end', '12:00')
  fireEvent.click(button('Add more hours on Monday'))
  fireEvent.click(button('Copy Monday’s hours to all open days'))
  expect(time('Saturday, second hours, start').value).toBe('13:00')
  expect(screen.queryByRole('checkbox', { name: 'Sunday available', checked: true })).toBeNull() // closed days stay closed
  expect(screen.queryByRole('button', { name: /^Copy/ })).toBeNull()
  expect(document.activeElement).toBe(button('Undo'))
  fireEvent.click(button('Undo'))
  expect(time('Saturday, first hours, end').value).toBe('12:00')
  expect(time('Monday, second hours, start').value).toBe('13:00') // only the copy is undone
  pick('Saturday, first hours, end', '13:00')
  expect(button('Copy Saturday’s hours to all open days')).toBeInTheDocument()
  pick('Saturday, first hours, end', '09:00')
  expect(screen.queryByRole('button', { name: /^Copy/ })).toBeNull() // not while it is wrong
})

const date = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } })
const off = async () => (await store.currentHost())!.availability.overrides.map((o) => o.date)

it('days off from one date to another: one chip, removed as one', async () => {
  await open([range(1, '09:00', '17:00')])
  date('From', '2027-01-09')
  date('To (optional)', '2027-01-08')
  expect(screen.getByRole('alert')).toHaveTextContent('To must be on or after From.')
  expect(button('Add days off').disabled).toBe(true)
  date('To (optional)', '2027-01-11')
  fireEvent.click(button('Add days off'))
  const list = await screen.findByRole('list', { name: 'Upcoming days off' })
  expect(within(list).getAllByRole('listitem')).toHaveLength(1)
  expect(await off()).toEqual(['2027-01-09', '2027-01-10', '2027-01-11'])
  expect(screen.getByLabelText<HTMLInputElement>('From').value).toBe('')
  // A single day is still one date.
  date('From', '2027-02-01')
  fireEvent.click(button('Add day off'))
  await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(2))
  fireEvent.click(within(list).getAllByRole('button')[0])
  await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(1))
  expect(await off()).toEqual(['2027-02-01'])
  expect(document.activeElement).toBe(within(list).getByRole('button'))
  fireEvent.click(within(list).getByRole('button'))
  await screen.findByText('No days off planned.')
  expect(document.activeElement).toBe(screen.getByLabelText('From'))
})

it('a day in the past is refused, and a run longer than can be saved', async () => {
  await open([range(1, '09:00', '17:00')])
  const save = vi.spyOn(store, 'setDaysOff')
  date('From', '2027-01-03')
  fireEvent.click(button('Add day off'))
  date('From', '2027-01-04')
  date('To (optional)', '2028-02-01')
  expect(screen.getByRole('alert')).toHaveTextContent('You can plan up to 366 days off.')
  expect(button('Add days off').disabled).toBe(true)
  expect(save).not.toHaveBeenCalled()
})

it('says how many bookings are in the days off, also after adding them', async () => {
  await open([range(1, '09:00', '17:00')])
  const slug = (await store.currentHost())!.eventTypes[0].slug
  const book = (start: string) => store.createBooking({ handle: 'anita', eventSlug: slug, start: new Date(start), guest: { name: 'Rahul', email: 'r@example.com' } })
  await book('2027-01-11T04:30:00Z')
  const gone = await book('2027-01-11T05:30:00Z')
  await book('2027-01-18T04:30:00Z')
  await store.cancelBooking(gone.id)
  date('From', '2027-01-11')
  expect(await screen.findByText(/1 booking is on this day\. It stays booked\./)).toBeInTheDocument()
  date('To (optional)', '2027-01-18')
  expect(await screen.findByText(/2 bookings are in these days\. They stay booked\./)).toBeInTheDocument()
  fireEvent.click(button('Add days off'))
  await screen.findByText('Saved')
  expect(screen.getByText(/2 bookings are in these days/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'See bookings' })).toHaveAttribute('href', '/app/bookings')
})

it('a saved time that is not in the list is shown as it is, and kept', async () => {
  await open([range(1, '05:15', '08:45')])
  expect([time('Monday, first hours, start').value, time('Monday, first hours, end').value]).toEqual(['05:15', '08:45'])
  fireEvent.click(button('Add more hours on Monday'))
  expect(time('Monday, second hours, start').value).toBe('09:45')
  fireEvent.click(button('Save hours'))
  await screen.findByText('Saved')
  expect(await saved()).toEqual([range(1, '05:15', '08:45'), range(1, '09:45', '11:45')])
})

it('with one of three ranges removed, the focus is on the next one', async () => {
  await open([range(1, '09:00', '10:00'), range(1, '12:00', '13:00'), range(1, '17:00', '23:00')])
  fireEvent.click(button(/^Remove Monday 9:00/))
  expect(document.activeElement).toBe(time('Monday, first hours, start'))
  fireEvent.click(button(/^Remove Monday 12:00/))
  expect(document.activeElement).toBe(time('Monday, first hours, start')) // no "Add hours" after 10 PM
})

it('after a failed save, edits are never mixed up with "Try again" or an old "Saved"', async () => {
  await open([range(1, '09:00', '17:00')])
  const save = vi.spyOn(store, 'saveHours').mockRejectedValueOnce(new Error('offline'))
  pick('Monday, first hours, end', '18:00')
  fireEvent.click(button('Save hours'))
  await screen.findByRole('button', { name: 'Try again' })
  pick('Monday, first hours, end', '19:00')
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull() // it would save the older hours
  fireEvent.click(button('Save hours'))
  await screen.findByText('Saved')
  expect(save.mock.lastCall![0]).toEqual([range(1, '09:00', '19:00')])
  pick('Monday, first hours, end', '20:00')
  expect(screen.queryByText('Saved')).toBeNull()
})

it('a second removal during the first does not bring the first day back', async () => {
  await open([range(1, '09:00', '17:00')])
  for (const d of ['2027-01-06', '2027-01-08']) {
    date('From', d)
    fireEvent.click(button('Add day off'))
    await screen.findByRole('button', { name: new RegExp(`^Remove .*${Number(d.slice(8))}`) })
  }
  const [first, second] = screen.getAllByRole('button', { name: /^Remove/ })
  fireEvent.click(first)
  fireEvent.click(second) // while the first is being saved
  await waitFor(() => expect(screen.getAllByRole('button', { name: /^Remove/ })).toHaveLength(1))
  await screen.findByText('Saved')
  expect(await off()).toEqual(['2027-01-08'])
})

it('days already off count once towards the most that can be planned', async () => {
  await open([range(1, '09:00', '17:00')])
  for (const to of ['2027-10-01', '2027-11-01']) {
    date('From', '2027-01-05')
    date('To (optional)', to)
    fireEvent.click(button('Add days off'))
    await screen.findByText('Saved')
  }
  expect((await off()).at(-1)).toBe('2027-11-01')
})

it('says nothing about a year that is still being typed', async () => {
  await open([range(1, '09:00', '17:00')])
  date('From', '2027-01-05')
  date('To (optional)', '0002-01-09')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(button('Add days off').disabled).toBe(true)
})
