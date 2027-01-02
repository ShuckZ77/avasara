import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LocalStore } from '@/data/local-store'
import { setStore } from '@/data/store'
import { BookingPage } from './BookingPage'
import { ManageBooking } from './ManageBooking'

// Monday 4 Jan 2027, 08:00 in Kolkata. The meeting type's limit is the default, 24 hours.
const NOW = new Date('2027-01-04T02:30:00Z')
let store: LocalStore
let at = NOW

/** Booked now for Wednesday 10:00 (limit: Tuesday 10:00), or for another time. */
async function booked(start = '2027-01-06T04:30:00Z') {
  const r = await store.createBooking({ handle: 'priya', eventSlug: 'intro', start: new Date(start), guest: { name: 'Rahul Verma', email: 'rahul@example.com' } })
  return { ...r, open: () => render(<MemoryRouter initialEntries={[`/b/${r.id}/${r.cancelToken}`]}><Routes><Route path="/b/:id/:token" element={<ManageBooking />} /></Routes></MemoryRouter>) }
}
const row = async () => (JSON.parse(JSON.stringify(await (store as unknown as { tables(): Promise<{ bookings: { status: string; late_cancel: boolean }[] }> }).tables())) as { bookings: { status: string; late_cancel: boolean }[] }).bookings[0]

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('avasara-guest-tz', 'Asia/Kolkata')
  at = NOW
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  vi.spyOn(Date, 'now').mockImplementation(() => at.getTime())
  store = new LocalStore({ now: () => at })
  setStore(store)
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); setStore(null) })

it('in time: says until when, with both buttons', async () => {
  (await booked()).open()
  expect(await screen.findByText(/^You can move or cancel until .*10:00\sAM\.$/i)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Reschedule' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Cancel booking' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /can’t come/ })).toBeNull()
})

it('too late: no move, but "I can’t come" frees the time and is marked late', async () => {
  const b = await booked()
  at = new Date('2027-01-05T06:00:00Z')
  b.open()
  expect(await screen.findByText(/too late to move this here\. Changes closed on .*10:00\sAM/i)).toHaveTextContent('contact Tony the way you got this link')
  expect(screen.queryByText(/If you move this booking later/)).toBeNull()
  expect(screen.queryByRole('button', { name: 'Reschedule' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Cancel booking' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'I can’t come' }))
  fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'I can’t come' }))
  expect(await screen.findByRole('heading', { name: 'Booking cancelled' })).toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('Tony can see this in Avasara.')
  expect(await row()).toMatchObject({ status: 'cancelled', late_cancel: true })
})

it('the limit passed while the page was open: cancelling says so, changes nothing, and offers "I can’t come"', async () => {
  const b = await booked()
  b.open()
  const button = await screen.findByRole('button', { name: 'Cancel booking' })
  at = new Date('2027-01-05T06:00:00Z')
  fireEvent.click(button)
  fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel booking' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('nothing has changed')
  expect(screen.getByRole('button', { name: 'I can’t come' })).toBeInTheDocument()
  expect((await row()).status).toBe('confirmed')
})

it('the limit passed while picking a new time: back to the booking, with the same words', async () => {
  const b = await booked()
  b.open()
  fireEvent.click(await screen.findByRole('button', { name: 'Reschedule' }))
  fireEvent.click((await screen.findAllByRole('button', { name: /^11:30/ }))[0])
  expect(screen.getByText(/so you may not be able to change it again here/)).toBeInTheDocument() // today is inside 24 hours
  at = new Date('2027-01-05T06:00:00Z')
  fireEvent.click(screen.getByRole('button', { name: /^Move to/ }))
  expect(await screen.findByRole('alert')).toHaveTextContent('nothing has changed')
  expect(screen.getByRole('button', { name: 'I can’t come' })).toBeInTheDocument()
})

it('a phone whose clock is ahead: the server says it has not started, so "I can’t come" is there', async () => {
  const b = await booked()
  at = new Date('2027-01-06T04:00:00Z') // half an hour before, at the server
  vi.mocked(Date.now).mockReturnValue(Date.parse('2027-01-06T05:00:00Z'))
  b.open()
  expect(await screen.findByRole('button', { name: 'I can’t come' })).toBeInTheDocument()
  expect(screen.queryByText(/has started/)).toBeNull()
})

it('a second tap while the answer is on its way does nothing', async () => {
  const b = await booked()
  at = new Date('2027-01-05T06:00:00Z')
  let answer = () => {}
  const sent = vi.spyOn(store, 'guestCancel').mockImplementation(() => new Promise((done) => { answer = done }))
  b.open()
  fireEvent.click(await screen.findByRole('button', { name: 'I can’t come' }))
  fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'I can’t come' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'I can’t come' })).toBeDisabled())
  fireEvent.click(screen.getByRole('button', { name: 'I can’t come' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  answer()
  expect(await screen.findByRole('heading', { name: 'Booking cancelled' })).toBeInTheDocument()
  expect(sent).toHaveBeenCalledTimes(1)
})

it('moving from a page that was open a while: the limit counts from this minute', async () => {
  const b = await booked()
  b.open()
  fireEvent.click(await screen.findByRole('button', { name: 'Reschedule' }))
  await screen.findAllByRole('button', { name: /^11:30/ })
  fireEvent.click(screen.getByRole('button', { name: /^Tue.*times$/ }))
  at = new Date('2027-01-04T06:30:00Z'); vi.setSystemTime(at) // noon
  fireEvent.click((await screen.findAllByRole('button', { name: /^\d+:\d\d/ }))[0])
  expect(screen.getByText(/so you may not be able to change it again here/)).toBeInTheDocument()
})

it('a booking with the old rule: no line, both buttons until the start', async () => {
  const b = await booked()
  const real = store.getGuestBooking.bind(store)
  store.getGuestBooking = async (id, token) => ({ ...await real(id, token), changeUntil: undefined, changeNoticeMin: undefined, late: undefined })
  b.open()
  expect(await screen.findByRole('button', { name: 'Reschedule' })).toBeInTheDocument()
  expect(screen.queryByText(/You can move or cancel/)).toBeNull()
})

it('booking: the limit is there before Confirm, and again with the private link', async () => {
  render(<MemoryRouter initialEntries={['/u/priya']}><Routes><Route path="/u/:handle" element={<BookingPage now={NOW} />} /></Routes></MemoryRouter>)
  fireEvent.click(await screen.findByRole('button', { name: /Intro call/ }))
  fireEvent.click((await screen.findAllByRole('button', { name: /^11:30/ }))[0])
  fireEvent.click(screen.getByRole('button', { name: /^Continue/ }))
  expect(screen.getByText('This is soon, so you can change it only for 15 minutes after booking.')).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Rahul Verma' } })
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'rahul@example.com' } })
  fireEvent.click(screen.getByRole('button', { name: 'Confirm booking' }))
  await waitFor(() => expect(screen.getByRole('heading', { name: "You're booked" })).toBeInTheDocument(), { timeout: 3000 })
  expect(screen.getByText(/You can change it here until 8:15\sAM\./i)).toBeInTheDocument()
})

it('booking from a page that was open a while: the line counts from this minute', async () => {
  render(<MemoryRouter initialEntries={['/u/priya']}><Routes><Route path="/u/:handle" element={<BookingPage />} /></Routes></MemoryRouter>)
  fireEvent.click(await screen.findByRole('button', { name: /Intro call/ }))
  fireEvent.click(await screen.findByRole('button', { name: /^Tue.*times$/ }))
  at = new Date('2027-01-04T06:30:00Z'); vi.setSystemTime(at) // noon: tomorrow morning is inside 24 hours now
  fireEvent.click((await screen.findAllByRole('button', { name: /^\d+:\d\d/ }))[0])
  fireEvent.click(screen.getByRole('button', { name: /^Continue/ }))
  expect(screen.getByText(/only for 15 minutes after booking/)).toBeInTheDocument()
})

it.each([[undefined, 1], [{ name: 'Dr. Asha Rao', email: 'asha@example.com', slug: 'intro' }, 0]])('the limit is for the guest to read, not for a host who books for them (%o)', async (bookFor, lines) => {
  render(<MemoryRouter initialEntries={[{ pathname: '/u/priya', state: bookFor && { bookFor } }]}><Routes><Route path="/u/:handle" element={<BookingPage />} /></Routes></MemoryRouter>)
  if (!bookFor) fireEvent.click(await screen.findByRole('button', { name: /Intro call/ }))
  const times = await screen.findByRole('group', { name: /times$/ })
  fireEvent.click(within(times).getAllByRole('button')[0])
  fireEvent.click(await screen.findByRole('button', { name: /^Continue/ }))
  await screen.findByRole('heading', { name: bookFor ? 'Dr. Asha\'s details' : 'Your details' })
  expect(screen.queryAllByText(/you can change it only|^You can move or cancel until/)).toHaveLength(lines)
})
