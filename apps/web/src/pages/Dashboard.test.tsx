import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it } from 'vitest'
import { LocalStore } from '@/data/local-store'
import { setStore, type HostBooking } from '@/data/store'
import { HostAreaContext } from '@/hooks/useHostArea'
import { Dashboard } from './Dashboard'

afterEach(() => { setStore(null); localStorage.clear() })

it('Upcoming names each day once', async () => {
  const at = (days: number, minutes: number): HostBooking => {
    const start = new Date(Date.UTC(2099, 0, 5 + days, 5, minutes))
    return { id: `${days}-${minutes}`, eventTitle: 'Intro call', durationMin: 30, meeting: 'Google Meet', guestName: 'Rahul Verma', guestEmail: 'r@example.com', start, end: new Date(start.getTime() + 18e5), status: 'confirmed', createdAt: start }
  }
  const store = new LocalStore()
  store.listMyBookings = async () => [at(0, 0), at(0, 30), at(1, 0)]
  setStore(store)
  const host = await store.signIn()
  render(<MemoryRouter><HostAreaContext.Provider value={{ host: { ...host, profile: { ...host.profile, timeZone: 'Asia/Kolkata' } }, setHost: () => {} }}><Dashboard /></HostAreaContext.Provider></MemoryRouter>)
  const day = (d: string) => new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(`${d}T06:00:00Z`))
  expect(await screen.findAllByText('Rahul Verma')).toHaveLength(3)
  expect(screen.getAllByText(day('2099-01-05'))).toHaveLength(1)
  expect(screen.getAllByText(day('2099-01-06'))).toHaveLength(1)
})

it.each([
  [['meeting link'], "We couldn't save your meeting link. Add it in Meetings."],
  [['notice and break'], "We couldn't save your notice and break. Add them in Meetings."],
  [['address', 'notice and break'], "We couldn't save your address, notice and break. Add them in Meetings."],
])('after setup, says when %s could not be saved', async (unsaved, words) => {
  const store = new LocalStore()
  setStore(store)
  const host = await store.signIn()
  render(<MemoryRouter initialEntries={[{ pathname: '/app', state: { welcome: true, unsaved } }]}><HostAreaContext.Provider value={{ host, setHost: () => {} }}><Dashboard /></HostAreaContext.Provider></MemoryRouter>)
  expect(screen.getByRole('heading', { name: 'Your link is ready' })).toBe(document.activeElement)
  expect(screen.getByRole('alert').textContent).toBe(words)
})

it('offers WhatsApp once: in the next step, or in the link card after "Later"', async () => {
  const store = new LocalStore()
  setStore(store)
  const host = await store.signIn()
  render(<MemoryRouter><HostAreaContext.Provider value={{ host, setHost: () => {} }}><Dashboard /></HostAreaContext.Provider></MemoryRouter>)
  const later = await screen.findByRole('button', { name: 'Later' })
  const share = () => screen.getAllByRole('link', { name: 'Share on WhatsApp' }).map((a) => a.closest('section')!.getAttribute('aria-label'))
  expect(share()).toEqual(['Next step'])
  fireEvent.click(later)
  expect(share()).toEqual([null])
})
