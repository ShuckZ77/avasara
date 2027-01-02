import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { EventType } from '@core/model.ts'
import { LocalStore } from '@/data/local-store'
import { setStore, type HostBooking } from '@/data/store'
import { HostAreaContext } from '@/hooks/useHostArea'
import { Dashboard } from '@/pages/Dashboard'
import { nextStep } from '@/lib/next-step'

vi.mock('@/lib/google-identity', () => ({ loadGoogleIdentity: vi.fn().mockResolvedValue({}), requestCalendarCode: vi.fn().mockResolvedValue('code'), scopesFor: () => '' }))
vi.mock('@/lib/push', () => ({ look: async () => ({ view: 'off', key: 'k', others: 0 }), remembered: () => null }))

const ON = { connected: true, healthy: true, calendar: true }
const OFF = { connected: false, healthy: false, calendar: false }
const demo = (o: Partial<EventType> = {}) => ({ id: 'e1', slug: 'demo', title: 'Demo class', durationMin: 30, meeting: 'Google Meet', active: true, ...o }) as EventType
const ask = (o: Partial<Parameters<typeof nextStep>[0]> = {}) => nextStep({ cloud: true, status: ON, eventTypes: [demo()], addresses: true, bookings: 0, later: () => false, ...o })?.kind

it.each([
  ['a broken connection comes first', { status: { ...ON, healthy: false }, eventTypes: [demo({ meeting: 'In person' })] }, 'reconnect'],
  ['then the calendar', { status: OFF, eventTypes: [demo({ meeting: 'In person' })] }, 'connect'],
  ['only the sheet is on', { status: { ...ON, calendar: false } }, 'connect'],
  ['then the address', { eventTypes: [demo(), demo({ meeting: 'In person' })] }, 'address'],
  ['then a missing link', { eventTypes: [demo({ meeting: 'Zoom' })] }, 'link'],
  ['then sharing, while nobody has booked', {}, 'share'],
  ['nothing once somebody has', { bookings: 1 }, undefined],
  ['no address question before the database can keep one', { addresses: false, eventTypes: [demo({ meeting: 'In person' })] }, 'share'],
  ['paused meetings don\'t count', { eventTypes: [demo({ meeting: 'In person', active: false })] }, 'share'],
  ['details that could not be read are not missing', { eventTypes: [demo({ meeting: 'In person', detailsUnknown: true }), demo({ meeting: 'Zoom', detailsUnknown: true })] }, 'share'],
  ['Google not known yet: nothing', { status: null }, undefined],
  ['bookings not known yet: nothing', { bookings: null }, undefined],
  ['no Google in this build', { cloud: false, status: null }, 'share'],
  ['"Later" on one shows the next', { status: OFF, later: (k: string) => k === 'connect' }, 'share'],
  ['a broken connection can\'t wait', { status: { ...ON, healthy: false }, later: () => true }, 'reconnect'],
] as [string, object, string | undefined][])('%s', (_name, o, kind) => { expect(ask(o)).toBe(kind) })

// The card on My Home, in a cloud build.
let status = vi.fn()
const connectCalendar = vi.fn()
async function home(bookings: HostBooking[] = [], more = {}) {
  const store = new LocalStore()
  const host = { ...await store.signIn(), eventTypes: [demo()] }
  Object.assign(store, { kind: 'supabase', calendarStatus: status, reminders: async () => undefined, connectCalendar, listMyBookings: async () => bookings, ...more })
  setStore(store)
  render(<MemoryRouter><HostAreaContext value={{ host, setHost: () => {} }}><Dashboard /></HostAreaContext></MemoryRouter>)
}
beforeEach(() => { vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'id.apps.googleusercontent.com'); status = vi.fn().mockResolvedValue(OFF); connectCalendar.mockReset() })
afterEach(() => { cleanup(); setStore(null); localStorage.clear(); vi.unstubAllEnvs() })
const card = () => screen.queryByRole('region', { name: 'Next step' })

it('asks Google\'s state once for both cards, connects from the top, then moves on', async () => {
  await home()
  const top = await screen.findByRole('region', { name: 'Next step' })
  expect(top).toHaveTextContent('Until then, guests get no invite.')
  expect(screen.queryByText(/Until you connect, guests get no calendar invite/)).toBeNull() // said once
  expect(status).toHaveBeenCalledTimes(1)
  connectCalendar.mockResolvedValue({ ...ON, mode: 'avasara' })
  fireEvent.click(top.querySelector('button')!)
  expect(await screen.findByText('Send it to one person you already know.')).toBeInTheDocument()
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Share your link' })).toHaveFocus()) // the focus moves just after the words change
  expect(screen.getByText('1 of 2 on')).toBeInTheDocument()
})

it('a failed connect is told in the card where it was pressed', async () => {
  await home()
  connectCalendar.mockRejectedValue(new Error('x'))
  fireEvent.click((await screen.findByRole('region', { name: 'Next step' })).querySelector('button')!)
  expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong. Try again.')
  expect(card()).toContainElement(screen.getByRole('alert'))
})

it('"Later" hides a card on this device for 7 days', async () => {
  status.mockResolvedValue(ON)
  await home()
  await screen.findByText('Share your link')
  fireEvent.click(screen.getByRole('button', { name: 'Later' }))
  expect(card()).toBeNull()
  expect(screen.getByRole('heading', { name: 'Your booking link' })).toHaveFocus()
  cleanup()
  const in7 = Date.now() + 7 * 86_400_000
  await home()
  await screen.findByText(/No upcoming bookings/)
  expect(card()).toBeNull()
  cleanup()
  const clock = vi.spyOn(Date, 'now').mockReturnValue(in7 + 1000)
  await home()
  expect(await screen.findByText('Share your link')).toBeInTheDocument()
  clock.mockRestore()
})

it('no card when the state of Google could not be read: its own card says so, and can ask again', async () => {
  status.mockRejectedValueOnce(new Error('down'))
  await home()
  await screen.findByText('Something went wrong. Try again.')
  expect(card()).toBeNull()
  expect(screen.queryByRole('button', { name: 'Connect Google Calendar' })).toBeNull() // we don't know that it is off
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('region', { name: 'Next step' })).toHaveTextContent('Connect Google Calendar')
  expect(screen.queryByText('Something went wrong. Try again.')).toBeNull()
})

it('alerts come last: one card at a time, and only once Google\'s state is known', async () => {
  vi.stubGlobal('Notification', { permission: 'default' })
  const start = new Date(Date.now() + 864e5)
  const one: HostBooking = { id: 'b1', eventTitle: 'Demo class', durationMin: 30, meeting: 'Google Meet', guestName: 'Rahul Verma', guestEmail: 'r@example.com', start, end: new Date(+start + 18e5), status: 'confirmed', createdAt: new Date() }
  const alerts = () => screen.queryByText('Get told when someone books')
  const open = async (bookings: HostBooking[]) => { await home(bookings, { push: {} }); await screen.findByRole('heading', { name: 'Alerts on this device' }) }
  status.mockResolvedValue({ ...ON, healthy: false })
  await open([one])
  expect(await screen.findByRole('region', { name: 'Next step' })).toHaveTextContent('Reconnect Google Calendar')
  expect(alerts()).toBeNull()
  cleanup(); status.mockRejectedValue(new Error('down'))
  await open([one])
  expect(alerts()).toBeNull()
  cleanup(); status.mockResolvedValue(ON)
  await open([])
  expect(alerts()).toBeNull()
  cleanup()
  await open([one])
  expect(alerts()).toBeInTheDocument()
  expect(card()).toBeNull()
  vi.unstubAllGlobals()
})
