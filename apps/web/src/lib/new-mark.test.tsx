import { act, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { HostAccount } from '@core/model.ts'
import { LocalStore } from '@/data/local-store'
import { setStore, type HostBooking } from '@/data/store'
import { HostAreaContext } from '@/hooks/useHostArea'
import { Dashboard } from '@/pages/Dashboard'
import { Bookings } from '@/pages/host/Bookings'

let host: HostAccount, list: HostBooking[], n = 0, clock = Date.UTC(2099, 0, 1)
/** `made`: minutes after the others. Meetings start a few hours from now, one an hour, so My Home lists them under today or tomorrow. */
const booking = (id: string, made: number, o: Partial<HostBooking> = {}): HostBooking => {
  const start = new Date(clock + (2 + n++) * 36e5)
  return { id, eventTitle: 'Intro call', durationMin: 30, meeting: 'Google Meet', guestName: id, guestEmail: 'r@example.com', start, end: new Date(start.getTime() + 18e5), status: 'confirmed', createdAt: new Date(Date.UTC(2027, 0, 1, 0, made)), ...o }
}
const Address = () => <output>{useLocation().search}</output>
async function open(Page: typeof Dashboard, url = '/') {
  const r = render(<MemoryRouter initialEntries={[url]}><HostAreaContext.Provider value={{ host, setHost: () => {} }}><Page /><Address /></HostAreaContext.Provider></MemoryRouter>)
  await act(async () => {})
  return r
}
/** Who is marked "New" on a page, then leave it. */
async function marked(Page: typeof Dashboard) {
  const { unmount } = await open(Page)
  const names = screen.queryAllByText('New').map((e) => e.parentElement!.firstChild!.textContent)
  unmount()
  return names
}
const nextVisit = () => { clock += 31 * 60_000 }

beforeEach(async () => {
  vi.spyOn(Date, 'now').mockImplementation(() => clock)
  const store = new LocalStore()
  store.listMyBookings = async () => [...list]
  setStore(store)
  const h = await store.signIn()
  host = { ...h, profile: { ...h.profile, id: `host-${clock}` } }
  clock += 86_400_000; clock = Math.min(clock, Date.UTC(2099, 0, 4)); n = 0
  list = [booking('Rahul Verma', 0)]
})
afterEach(() => { vi.restoreAllMocks(); setStore(null); localStorage.clear(); list = [] })

describe('the "New" mark', () => {
  it('first visit marks nothing; then a booking made between two visits is marked once, on both pages', async () => {
    expect(await marked(Dashboard)).toEqual([])
    nextVisit()
    list.push(booking('Asha Nair', 5))
    expect(await marked(Dashboard)).toEqual(['Asha Nair'])
    expect(await marked(Bookings)).toEqual(['Asha Nair'])
    nextVisit()
    expect(await marked(Dashboard)).toEqual([])
    expect(await marked(Bookings)).toEqual([])
  })
  it('a new host with an empty list: the very first booking is marked', async () => {
    list = []
    await marked(Dashboard); nextVisit()
    list.push(booking('Rahul Verma', 0))
    expect(await marked(Bookings)).toEqual(['Rahul Verma'])
  })
  it('My Home shows three: a new one further down is not lost', async () => {
    list = ['a', 'b', 'c'].map((id) => booking(id, 0))
    await marked(Bookings); nextVisit()
    list.push(booking('Asha Nair', 5))
    expect(await marked(Dashboard)).toEqual([]); nextVisit()
    expect(await marked(Bookings)).toEqual(['Asha Nair'])
  })
  it('a new one for a later day: My Home says so, and Bookings marks it', async () => {
    await marked(Dashboard); nextVisit()
    list.push(booking('Asha Nair', 5, { start: new Date(clock + 9 * 864e5), end: new Date(clock + 9 * 864e5 + 18e5) }))
    const { unmount } = await open(Dashboard)
    expect(screen.getByRole('link', { name: '1 new booking for a later day' })).toHaveAttribute('href', '/app/bookings')
    unmount(); nextVisit()
    expect(await marked(Bookings)).toEqual(['Asha Nair'])
  })
  it('a cancelled booking is not new', async () => {
    await marked(Dashboard); nextVisit()
    list.push(booking('Asha Nair', 5, { status: 'cancelled' }))
    expect(await marked(Bookings)).toEqual([])
  })
  it('storage blocked: no mark and no error', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('blocked', 'SecurityError') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('blocked', 'SecurityError') })
    await marked(Bookings); nextVisit()
    list.push(booking('Asha Nair', 5))
    expect(await marked(Bookings)).toEqual([])
  })
})

describe('a tapped alert: /app/bookings?b=<booking>', () => {
  it('opens its tab, with the card in focus, and the address is plain again', async () => {
    list.push(booking('old', 1, { guestName: 'Asha Nair', status: 'cancelled' }))
    await open(Bookings, '/?b=old')
    expect(screen.getByRole('tab', { name: /cancelled/i })).toHaveAttribute('aria-selected', 'true')
    expect(document.activeElement).toHaveTextContent('Asha Nair')
    expect(screen.getByText('', { selector: 'output' })).toBeEmptyDOMElement()
  })
  it('a booking that is gone is said so', async () => {
    await open(Bookings, '/?b=nope')
    expect(screen.getByRole('alert')).toHaveTextContent('That booking was not found.')
    expect(screen.getByText('Rahul Verma')).toBeInTheDocument()
  })
})
