import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LocalStore } from '@/data/local-store'
import { setStore, type HostBooking } from '@/data/store'
import { SupabaseStore } from '@/data/supabase-store'
import { HostAreaContext } from '@/hooks/useHostArea'
import { Bookings } from './Bookings'

const day = (n: number) => new Date(Date.now() + n * 86_400_000)
const booking = (id: string, o: Partial<HostBooking> = {}): HostBooking => ({
  id, eventTitle: 'Maths', durationMin: 30, meeting: 'Google Meet', guestName: `Guest ${id}`, guestEmail: `${id}@example.com`, start: day(1), end: new Date(day(1).getTime() + 1_800_000), status: 'confirmed', createdAt: day(-1), ...o,
})
let store: LocalStore & { removedInGoogle?: () => Promise<string[]> }
beforeEach(() => { localStorage.clear(); store = new LocalStore(); setStore(store) })
afterEach(() => setStore(null))
async function open(list: HostBooking[]) {
  await store.signIn()
  const host = await store.completeSetup({ name: 'Anita Rao', handle: 'anita', timeZone: 'Asia/Kolkata', weekly: [{ weekday: 1, start: '10:00', end: '13:00' }], firstEvent: { title: 'Maths', durationMin: 30, meeting: 'Google Meet' } })
  store.listMyBookings = async () => list
  render(<MemoryRouter><HostAreaContext value={{ host, setHost: () => {} }}><Bookings /></HostAreaContext></MemoryRouter>)
  await screen.findByRole('tab', { name: /upcoming/i })
}
const ASK = 'Removed in Google: cancel this booking?'

it('asks on that booking only, and cancels nothing until the host says so', async () => {
  store.removedInGoogle = async () => ['b']
  const cancel = vi.fn(async () => {})
  store.cancelBooking = cancel
  await open([booking('a'), booking('b')])
  const card = (await screen.findByText(ASK)).closest('li')!
  expect(card).toHaveTextContent('Guest b')
  expect(screen.getAllByText(ASK)).toHaveLength(1)
  expect(cancel).not.toHaveBeenCalled()
  fireEvent.click(within(card).getByRole('button', { name: 'Cancel booking' }))
  const dialog = await screen.findByRole('dialog')
  expect(dialog).toHaveTextContent('already gone from your Google Calendar')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel booking' }))
  await waitFor(() => expect(cancel).toHaveBeenCalledWith('b'))
})
it('Google can’t be read: nothing is shown', async () => {
  const asked = vi.fn(async () => { throw new Error('down') })
  store.removedInGoogle = asked
  await open([booking('a')])
  await waitFor(() => expect(asked).toHaveBeenCalledTimes(1))
  expect(screen.queryByText(ASK)).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})
it('nothing ahead: Google is not asked. A late cancel says so', async () => {
  const asked = vi.fn(async () => [])
  store.removedInGoogle = asked
  await open([booking('a', { start: day(-2), end: day(-2) }), booking('b', { status: 'cancelled', lateCancel: true }), booking('c', { status: 'cancelled' })])
  fireEvent.click(screen.getByRole('tab', { name: /cancelled/i }))
  expect(screen.getByText('Guest b').closest('li')).toHaveTextContent('Cancelled late')
  expect(screen.getByText('Guest c').closest('li')).not.toHaveTextContent('Cancelled late')
  expect(asked).not.toHaveBeenCalled()
})
it('the cloud store asks our server as the signed-in host', async () => {
  const sent: unknown[] = []
  const cloud = new SupabaseStore({ url: 'https://x.supabase.co', key: 'k' }, {
    makeClient: async () => ({ auth: { getSession: async () => ({ data: { session: { access_token: 'jwt' } } }) } }) as never,
    fetch: async (url, init) => { sent.push([String(url), init?.body, new Headers(init?.headers).get('Authorization')]); return new Response('{"ids":["b"]}') },
  })
  expect(await cloud.removedInGoogle()).toEqual(['b'])
  expect(sent).toEqual([['https://x.supabase.co/functions/v1/host-actions', '{"action":"removed-in-google"}', 'Bearer jwt']])
})
