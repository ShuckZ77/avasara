import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { avaError } from '@/data/errors'
import { LocalStore } from '@/data/local-store'
import { setStore } from '@/data/store'
import { ManageBooking } from './ManageBooking'

// Monday 4 Jan 2027, 08:00 in Kolkata.
const NOW = new Date('2027-01-04T02:30:00Z')
let store: LocalStore
let at = NOW

async function booked() {
  const start = new Date('2027-01-04T04:30:00Z')
  const r = await store.createBooking({ handle: 'priya', eventSlug: 'intro', start, guest: { name: 'Rahul Verma', email: 'rahul@example.com' } })
  return { ...r, open: () => render(<MemoryRouter initialEntries={[`/b/${r.id}/${r.cancelToken}`]}><Routes><Route path="/b/:id/:token" element={<ManageBooking />} /></Routes></MemoryRouter>) }
}

beforeEach(() => {
  localStorage.clear()
  at = NOW
  vi.useFakeTimers({ toFake: ['Date'], now: NOW }) // the time picker starts at today
  vi.spyOn(Date, 'now').mockImplementation(() => at.getTime())
  store = new LocalStore({ now: () => at })
  setStore(store)
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); setStore(null) })

describe("the guest's private page", () => {
  it('in person: shows where to go, until it is cancelled', async () => {
    const b = await booked()
    const real = store.getGuestBooking.bind(store)
    store.getGuestBooking = async (id, token) => ({ ...await real(id, token), meeting: 'In person', address: '12 MG Road, Pune' })
    b.open()
    expect(await screen.findByText('12 MG Road, Pune')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel booking' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel booking' }))
    expect(await screen.findByRole('heading', { name: 'Booking cancelled' })).toBeInTheDocument()
    expect(screen.queryByText('12 MG Road, Pune')).toBeNull()
  })

  it('offers to move or cancel before the meeting, and no longer once it has started', async () => {
    const b = await booked()
    const first = b.open()
    expect(await screen.findByRole('button', { name: 'Reschedule' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel booking' })).toBeInTheDocument()
    first.unmount()
    at = b.start
    b.open()
    expect(await screen.findByText(/This meeting has started/)).toHaveTextContent('Tony')
    expect(screen.queryByRole('button', { name: 'Reschedule' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Cancel booking' })).toBeNull()
  })

  it('no connection is not a bad link: says so and can try again', async () => {
    const b = await booked()
    const real = store.getGuestBooking.bind(store)
    store.getGuestBooking = async () => { throw avaError('AVA-9003') }
    b.open()
    expect(await screen.findByRole('alert')).toHaveTextContent("Can't reach Avasara")
    expect(screen.queryByText('Link not valid')).toBeNull()
    store.getGuestBooking = real
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Your booking' })).toBeInTheDocument()
  })

  it('a lost answer to Cancel does not claim the booking still stands', async () => {
    const b = await booked()
    store.guestCancel = async () => { throw avaError('AVA-9003') }
    b.open()
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel booking' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel booking' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("We couldn't hear back")
    expect(screen.getByRole('alert')).not.toHaveTextContent('has not been cancelled')
  })

  it('a lost answer to a move: looks first, and never shows a time it is not sure of', async () => {
    const b = await booked()
    const real = { move: store.guestReschedule.bind(store), get: store.getGuestBooking.bind(store) }
    store.guestReschedule = async (...a) => { await real.move(...a); throw avaError('AVA-9003') } // it worked; we never heard
    b.open()
    fireEvent.click(await screen.findByRole('button', { name: 'Reschedule' }))
    store.getGuestBooking = async () => { throw avaError('AVA-9003') }
    fireEvent.click((await screen.findAllByRole('button', { name: /^11:30/ }))[0])
    fireEvent.click(screen.getByRole('button', { name: /^Move to/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent("we don't know if the booking moved")
    store.getGuestBooking = real.get
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }))
    expect(await screen.findByText(/Your booking is moved/)).toBeInTheDocument()
  })
  it('a move that never arrived: says it has not moved and offers the times again', async () => {
    const b = await booked()
    store.guestReschedule = async () => { throw avaError('AVA-9003') }
    b.open()
    fireEvent.click(await screen.findByRole('button', { name: 'Reschedule' }))
    fireEvent.click((await screen.findAllByRole('button', { name: /^11:30/ }))[0])
    fireEvent.click(screen.getByRole('button', { name: /^Move to/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent("hasn't moved")
    expect(await screen.findByRole('button', { name: 'Pick a new time' })).toBeDisabled()
  })

  it('a slow answer: says it is still loading after 5 seconds', async () => {
    const b = await booked()
    store.getGuestBooking = () => new Promise(() => {})
    vi.useFakeTimers()
    b.open()
    await act(() => vi.advanceTimersByTimeAsync(4_900))
    expect(screen.queryByText(/Still loading/)).toBeNull()
    await act(() => vi.advanceTimersByTimeAsync(200))
    expect(screen.getByText(/Still loading/)).toBeInTheDocument()
  })
})
