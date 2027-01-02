import { act, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LocalStore } from '@/data/local-store'
import { setStore, type HostBooking } from '@/data/store'
import { HostAreaContext } from '@/hooks/useHostArea'
import { Dashboard } from '@/pages/Dashboard'
import { Bookings } from '@/pages/host/Bookings'

// Monday 4 January 2027, 9:30 AM in India.
const NOW = new Date('2027-01-04T04:00:00Z'), H = 3_600_000
const booking = (id: string, hours: number, o: Partial<HostBooking> = {}): HostBooking => {
  const start = new Date(+NOW + hours * H)
  return { id, eventTitle: 'Demo class', durationMin: 30, meeting: 'Google Meet', guestName: `Guest ${id}`, guestEmail: 'rahul@example.com', guestPhone: '+91 98765 43210', start, end: new Date(+start + H / 2), status: 'confirmed', createdAt: new Date(0), attended: null, lateCancel: false, saidYes: false, ...o }
}
let store: LocalStore
let asked: string[][]
async function open(Page: typeof Dashboard | typeof Bookings, list: HostBooking[]) {
  store.listMyBookings = async () => list
  const host = (await store.currentHost())!
  await act(async () => { render(<MemoryRouter initialEntries={['/app']}><HostAreaContext value={{ host, setHost: () => {} }}><Page /></HostAreaContext></MemoryRouter>) })
}
const text = async (id: string) => new URL((await screen.findByRole('link', { name: `Remind Guest ${id} on WhatsApp` })).getAttribute('href')!).searchParams.get('text')!

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  localStorage.clear()
  store = new LocalStore({ now: () => NOW })
  setStore(store)
  await store.signIn()
  await store.completeSetup({ name: 'Anita Rao', handle: 'anita', timeZone: 'Asia/Kolkata', weekly: [{ weekday: 1, start: '12:00', end: '15:00' }], firstEvent: { title: 'Demo class', durationMin: 30, meeting: 'Google Meet' } })
  asked = []
  store.comingLinks = async (ids) => { asked.push(ids); return Object.fromEntries(ids.map((id) => [id, `https://x.io/c/${id}#t`])) }
})
afterEach(() => { setStore(null); vi.useRealTimers() })

it.each([['My Home', Dashboard], ['Bookings', Bookings]] as const)('%s: the reminder asks "Still coming?" for the next 48 hours', async (_n, Page) => {
  await open(Page, [booking('a', 2), booking('b', 30), booking('c', 49), booking('gone', 3, { status: 'cancelled' }), booking('past', -3)])
  await waitFor(async () => expect(await text('a')).toContain('\n\nStill coming? Please tap here: https://x.io/c/a#t\n\nSee you then!'))
  expect(asked).toEqual([['a', 'b']])
})

it('no link, or not available yet: exactly the old reminder, and no error', async () => {
  store.comingLinks = async () => { throw new Error('down') }
  await open(Bookings, [booking('a', 2)])
  expect(await text('a')).toMatch(/^Hi Guest, a reminder about our Demo class on Monday 4 January at 11:30\sam \(India Standard Time\)\.\n\nJoin here: \[paste your meeting link\]\n\nSee you then!\nAnita$/i)
  expect(screen.queryByRole('alert')).toBeNull()
})

it('before migration 0016 nobody is asked', async () => {
  await open(Bookings, [booking('a', 2, { saidYes: undefined, attended: undefined, lateCancel: undefined })])
  expect(await text('a')).not.toContain('Still coming')
  expect(asked).toEqual([])
})

it('a full two days: 20 at a time', async () => {
  await open(Bookings, Array.from({ length: 45 }, (_, i) => booking(`n${i}`, 1 + i)))
  await waitFor(() => expect(asked.map((a) => a.length)).toEqual([20, 20, 5]))
})

it('"Said yes" beside the name until the meeting starts; not on a cancelled one', async () => {
  await open(Bookings, [booking('a', 2, { saidYes: true }), booking('b', 3), booking('now', -0.2, { saidYes: true })])
  await screen.findByText('Guest a')
  expect(screen.getAllByText('Said yes')).toHaveLength(1)
  act(() => screen.getByRole('tab', { name: /cancelled/i }).click())
  expect(screen.queryByText('Said yes')).toBeNull()
})
