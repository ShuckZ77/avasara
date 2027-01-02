import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AvasaraError } from '@core/model.ts'
import { LocalStore } from '@/data/local-store'
import { loadGoogleIdentity, requestCalendarCode } from '@/lib/google-identity'
import { Setup } from './Setup'

vi.mock('@/lib/google-identity', () => ({ loadGoogleIdentity: vi.fn(), requestCalendarCode: vi.fn(), scopesFor: () => '' }))
let store: LocalStore
vi.mock('@/data/store', () => ({ getStore: () => store }))

beforeEach(async () => {
  localStorage.clear()
  store = new LocalStore()
  await store.signIn()
  vi.mocked(loadGoogleIdentity).mockReset().mockResolvedValue({} as never)
  vi.mocked(requestCalendarCode).mockReset().mockResolvedValue('code')
})
afterEach(() => { cleanup(); vi.unstubAllEnvs() })

const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })
const Home = () => <p>My Home {JSON.stringify(useLocation().state)}</p>
async function toMeeting() {
  render(<MemoryRouter initialEntries={['/setup']}><Routes><Route path="/setup" element={<Setup />} /><Route path="/app" element={<Home />} /></Routes></MemoryRouter>)
  fireEvent.change(await screen.findByLabelText('Your name'), { target: { value: 'Anita Rao' } })
  await screen.findByText('Available')
  fireEvent.click(button('Next'))
  fireEvent.click(button('Next'))
}
const connectCalendar = vi.fn()
function cloud() {
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'id.apps.googleusercontent.com')
  Object.assign(store, { kind: 'supabase', connectCalendar: connectCalendar.mockReset().mockResolvedValue({ connected: true, healthy: true, calendar: true }), calendarStatus: async () => ({ connected: false, healthy: false, calendar: false }) })
}

it('a template keeps its notice, break and description, and the last one picked wins', async () => {
  await toMeeting()
  fireEvent.click(button('Coaching session'))
  expect(screen.getByText('Includes 12 hours notice and a 15 minute break. Change it later in Meetings.')).toBeInTheDocument()
  fireEvent.click(button('Quick chat'))
  expect(screen.getByText('Includes 1 hour notice. Change it later in Meetings.')).toBeInTheDocument()
  fireEvent.click(button('Demo class'))
  fireEvent.click(button('Create my link'))
  expect((await screen.findByText(/My Home/)).textContent).not.toContain('unsaved')
  expect((await store.currentHost())!.eventTypes[0]).toMatchObject({ title: 'Demo class', minNoticeMin: 240, bufferAfterMin: 10, description: 'A short trial lesson, so we can see what you need.' })
})

it('the template\'s rules could not be saved: the link works, and My Home says what is missing', async () => {
  await toMeeting()
  fireEvent.click(button('Demo class'))
  vi.spyOn(store, 'saveEventType').mockRejectedValue(new Error('offline'))
  fireEvent.click(button('Create my link'))
  expect((await screen.findByText(/My Home/)).textContent).toContain('"unsaved":["notice and break"]')
  expect((await store.currentHost())!.setupComplete).toBe(true)
})

it('this copy has no Google: three steps, then My Home', async () => {
  await toMeeting()
  expect(screen.getByRole('list', { name: 'Setup progress' })).toHaveTextContent('LinkHoursMeeting')
  expect(screen.queryByText('Google')).toBeNull()
})

it('connects Google as the last step; Google\'s script is loaded before the tap', async () => {
  cloud()
  let ready = () => {}
  vi.mocked(loadGoogleIdentity).mockReturnValue(new Promise((r) => { ready = () => r({} as never) }))
  await toMeeting()
  expect(loadGoogleIdentity).not.toHaveBeenCalled()
  fireEvent.click(button('Create my link'))
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Connect Google Calendar' })).toHaveFocus())
  expect(button('Getting Google ready…').getAttribute('aria-disabled')).toBe('true')
  expect(screen.getByText('Guests get an invite with the Meet link')).toBeInTheDocument()
  expect((await store.currentHost())!.setupComplete).toBe(true) // nothing is lost from here on
  ready()
  await waitFor(() => expect(button('Connect Google Calendar').getAttribute('aria-disabled')).toBe('false'))
  fireEvent.click(button('Connect Google Calendar'))
  expect((await screen.findByText(/My Home/)).textContent).toContain('"connected":true')
  expect(connectCalendar).toHaveBeenCalledWith('code', ['calendar'])
})

it.each([
  ['window closed', new Error('popup_closed'), 'status', 'Not connected yet. Try again when you are ready.'],
  ['pop-up blocked', new Error('popup_failed_to_open'), 'alert', 'Your browser blocked the Google window. Allow pop-ups for this site and try again.'],
  ['a box left empty', new AvasaraError('AVA-1004', 'x'), 'alert', 'Google Calendar was not allowed. Connect again and tick all the boxes.'],
  ['anything else', new Error('down'), 'alert', "Couldn't connect. Your link is ready and safe. Try again, or do this later from My Home."],
])('%s: says so, and "Not now" still leads on', async (_name, error, role, words) => {
  cloud()
  await toMeeting()
  fireEvent.click(button('Phone call'))
  fireEvent.click(button('Create my link'))
  await screen.findByText('Guests get a calendar invite')
  expect(screen.queryByText(/Meet link/)).toBeNull()
  vi.mocked(requestCalendarCode).mockRejectedValue(error)
  fireEvent.click(await screen.findByRole('button', { name: 'Connect Google Calendar' }))
  expect(await screen.findByText(words)).toHaveAttribute('role', role)
  fireEvent.click(button('Not now'))
  expect((await screen.findByText(/My Home/)).textContent).not.toContain('connected')
})

it.each([[15, 'Guests get an invite with the address'], [14, 'Guests get a calendar invite']])('database %i: promises the address only when one was saved', async (version, words) => {
  cloud()
  store.schema = async () => version
  await toMeeting()
  fireEvent.click(button('In person'))
  const field = screen.queryByLabelText('Where do you meet?')
  if (field) fireEvent.change(field, { target: { value: '12 MG Road' } })
  fireEvent.click(button('Create my link'))
  expect(await screen.findByText(words)).toBeInTheDocument()
})
