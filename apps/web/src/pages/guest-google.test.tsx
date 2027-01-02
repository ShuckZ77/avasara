// A meeting whose guests sign in with Google: the switch, the form, and "Book next". Google's script and our server are
// stand-ins here; the real check of a sign-in is tested in _shared/google-id.test.ts.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { EventType } from '@core/model.ts'
import { GuestStoreContext } from '@/data/guest-store'
import { LocalStore } from '@/data/local-store'
import { setStore } from '@/data/store'
import { HostAreaContext } from '@/hooks/useHostArea'
import { insideAnApp, loadGoogleIdentity } from '@/lib/google-identity'
import { BookingPage } from './BookingPage'
import { Meetings } from './host/Meetings'

vi.mock('@/lib/google-identity', async (real) => ({ ...await real<object>(), loadGoogleIdentity: vi.fn() }))
const NOW = new Date('2027-01-04T02:30:00Z')
const token = (o: object) => `h.${btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}.s`
const RAHUL = token({ name: 'Rahul Vérma', email: 'rahul@example.com' })

let store: LocalStore, type: EventType, answer: (credential: string) => void
const page = (state?: object, embed?: boolean) => {
  const body = <MemoryRouter initialEntries={[{ pathname: '/u/anita', state }]}><Routes><Route path="/u/:handle" element={<BookingPage now={NOW} />} /></Routes></MemoryRouter>
  return render(embed ? <GuestStoreContext.Provider value={{ store, base: '', embed: true }}>{body}</GuestStoreContext.Provider> : body)
}
const toDetails = async () => {
  fireEvent.click((await screen.findAllByRole('button', { name: /^12:00/ }))[0])
  fireEvent.click(screen.getByRole('button', { name: /^Continue/ }))
}
const signIn = async (credential = RAHUL) => { await waitFor(() => expect(answer).toBeDefined()); act(() => answer(credential)) }
const confirm = () => fireEvent.click(screen.getByRole('button', { name: 'Confirm booking' }))
const turn = async (guestGoogle: boolean) => { type = (await store.saveEventType({ ...type, guestGoogle })).eventTypes[0] }

beforeEach(async () => {
  localStorage.clear()
  localStorage.setItem('avasara-guest-tz', 'Asia/Kolkata')
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'id.apps.googleusercontent.com')
  answer = undefined!
  vi.mocked(loadGoogleIdentity).mockReset().mockResolvedValue({ initialize: (o: { callback: (r: { credential: string }) => void }) => { answer = (credential) => o.callback({ credential }) }, renderButton: () => {} } as never)
  store = new LocalStore({ now: () => NOW })
  Object.defineProperty(store, 'kind', { value: 'supabase' }) // as on the live site, where Google's button exists
  setStore(store)
  await store.signIn()
  type = (await store.completeSetup({ name: 'Anita Rao', handle: 'anita', timeZone: 'Asia/Kolkata', weekly: [{ weekday: 1, start: '12:00', end: '15:00' }], firstEvent: { title: 'Demo class', durationMin: 30, meeting: 'Google Meet' } })).eventTypes[0]
})
afterEach(() => { setStore(null); vi.unstubAllEnvs(); vi.restoreAllMocks() })

it('off: the form is what it was and Google is never loaded', async () => {
  page()
  await toDetails()
  expect(screen.getByLabelText('Name')).toBeInTheDocument()
  expect(document.body.textContent).not.toMatch(/sign in with Google/i)
  expect(loadGoogleIdentity).not.toHaveBeenCalled()
})

it('says it before a time is picked; one line replaces Name and Email; the sign-in goes with the booking', async () => {
  await turn(true)
  const book = vi.spyOn(store, 'createBooking')
  page()
  expect((await screen.findAllByText("You'll sign in with Google to book."))[0]).toBeInTheDocument()
  await toDetails()
  expect(await screen.findByText('Anita asks guests to sign in with Google.')).toBeInTheDocument()
  expect(screen.queryByLabelText('Name')).toBeNull()
  expect(screen.queryByLabelText(/^Phone/)).toBeNull()
  expect(screen.queryByRole('button', { name: 'Confirm booking' })).toBeNull()
  expect(screen.getByText('Getting Google sign-in ready…')).toBeInTheDocument() // no jokes here
  await signIn()
  const line = screen.getByText(/^Booking as/)
  expect(line).toHaveTextContent('Booking as Rahul Vérma, rahul@example.com')
  expect(line).toHaveFocus()
  expect(screen.queryByLabelText('Name')).toBeNull()
  fireEvent.change(screen.getByLabelText('Phone (optional)'), { target: { value: '+91 98765 43210' } })
  confirm()
  expect(await screen.findByRole('heading', { name: "You're booked" }, { timeout: 3000 })).toBeInTheDocument()
  expect(book.mock.calls[0][0].guest).toMatchObject({ name: 'Rahul Vérma', email: 'rahul@example.com', credential: RAHUL })
  expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(RAHUL)
  expect((await store.listMyBookings())[0]).toMatchObject({ guestName: 'Rahul Vérma', guestVerified: true })
})

it('another account: the button comes back, what was typed stays', async () => {
  await turn(true)
  page()
  await toDetails()
  await signIn()
  fireEvent.change(screen.getByLabelText('Phone (optional)'), { target: { value: '+91 98765 43210' } })
  fireEvent.click(screen.getByRole('button', { name: 'Use another account' }))
  expect(await screen.findByText('Anita asks guests to sign in with Google.')).toBeInTheDocument()
  await signIn(token({ name: '', email: 'sita@example.com' }))
  expect(screen.getByText(/^Booking as/)).toHaveTextContent('Booking as sita, sita@example.com')
  expect(screen.getByLabelText('Phone (optional)')).toHaveValue('+91 98765 43210')
})

it('a Google name with a link is refused there, in words', async () => {
  await turn(true)
  page()
  await toDetails()
  await signIn(token({ name: 'www.win.example', email: 'w@example.com' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Choose another account.')
  expect(screen.queryByText(/^Booking as/)).toBeNull()
})

it('switched on while the guest was typing: told so, and their answers are kept', async () => {
  page()
  await toDetails()
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Rahul' } })
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'typed@example.com' } })
  fireEvent.change(screen.getByLabelText(/^Anything to share/), { target: { value: 'About algebra' } })
  await turn(true)
  confirm()
  const note = await screen.findByText('Anita now asks guests to sign in with Google. Your answers are kept.')
  expect(note).toHaveFocus()
  await signIn()
  expect(screen.queryByText(/now asks guests/)).toBeNull()
  expect(screen.getByLabelText(/^Anything to share/)).toHaveValue('About algebra')
  confirm()
  await screen.findByRole('heading', { name: "You're booked" }, { timeout: 3000 })
  expect((await store.listMyBookings())[0]).toMatchObject({ guestEmail: 'rahul@example.com', notes: 'About algebra' })
})

it('a sign-in the server finds too old: sign in again, the time and the answers stay', async () => {
  await turn(true)
  page()
  await toDetails()
  await signIn()
  fireEvent.change(screen.getByLabelText(/^Anything to share/), { target: { value: 'About algebra' } })
  const { avaError } = await import('@/data/errors')
  vi.spyOn(store, 'createBooking').mockRejectedValueOnce(avaError('AVA-3013'))
  confirm()
  expect(await screen.findByText('Your Google sign-in timed out. Sign in again; your answers are kept.')).toHaveFocus()
  expect(screen.queryByText(/^Booking as/)).toBeNull()
  await signIn()
  expect(screen.getByLabelText(/^Anything to share/)).toHaveValue('About algebra')
})

it('the time went while they signed in: back to the times, still signed in', async () => {
  await turn(true)
  page()
  await toDetails()
  await signIn()
  const { avaError } = await import('@/data/errors')
  vi.spyOn(store, 'createBooking').mockRejectedValueOnce(avaError('AVA-3001'))
  confirm()
  expect(await screen.findByText(/Someone just took that time/)).toBeInTheDocument()
  await toDetails()
  expect(screen.getByText(/^Booking as/)).toBeInTheDocument()
})

it('Google blocked: says what to do, and trying again loads it', async () => {
  await turn(true)
  vi.mocked(loadGoogleIdentity).mockRejectedValueOnce(new Error('blocked'))
  page()
  await toDetails()
  expect(await screen.findByText(/Google sign-in didn’t load\. Try again, or open this page in Chrome or Safari\./)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  await signIn()
  expect(screen.getByText(/^Booking as/)).toBeInTheDocument()
})

it('an app we don’t know: after Google’s button was tapped, the way out is there', async () => {
  await turn(true)
  page()
  await toDetails()
  await waitFor(() => expect(answer).toBeDefined())
  expect(screen.queryByRole('button', { name: 'Copy link' })).toBeNull()
  fireEvent.blur(window)
  expect(screen.getByText(/Google didn’t let you sign in here\?/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Copy link' })).toHaveAttribute('type', 'button')
})

it('inside a website: a link to the same meeting in a new tab, and no Google', async () => {
  await turn(true)
  page(undefined, true)
  await toDetails()
  const link = await screen.findByRole('link', { name: 'Open in a new tab' })
  expect(link).toHaveAttribute('target', '_blank')
  expect(link).toHaveAttribute('href', expect.stringMatching(/\/u\/anita\?meeting=demo-class$/))
  expect(loadGoogleIdentity).not.toHaveBeenCalled()
})

it('inside another app: the link to copy', async () => {
  await turn(true)
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14; Pixel 7; wv) AppleWebKit/537.36 Version/4.0 Chrome/130 Mobile Safari/537.36')
  page()
  await toDetails()
  expect(await screen.findByText(/doesn’t work inside some apps/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument()
  expect(loadGoogleIdentity).not.toHaveBeenCalled()
})

it('inside another app, switched on while typing: Copy link sends no booking, and shows the link when copying is not allowed', async () => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14; Pixel 7; wv) AppleWebKit/537.36 Version/4.0 Chrome/130 Mobile Safari/537.36')
  sessionStorage.setItem('avasara-src', 'whatsapp')
  const book = vi.spyOn(store, 'createBooking')
  page()
  await toDetails()
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Rahul' } })
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'typed@example.com' } })
  await turn(true)
  confirm()
  fireEvent.click(await screen.findByRole('button', { name: 'Copy link' }, { timeout: 3000 }))
  expect(await screen.findByText(/\/u\/anita\?meeting=demo-class&src=whatsapp$/)).toBeInTheDocument()
  expect(book).toHaveBeenCalledTimes(1)
  sessionStorage.clear()
})

it('knows an app’s own browser from Chrome, Safari and the Home Screen', () => {
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
  expect(insideAnApp(`${iphone} Mobile/15E148 Instagram 300.0`, false)).toBe(true)
  expect(insideAnApp(`${iphone} Mobile/15E148`, false)).toBe(true)
  expect(insideAnApp(`${iphone} Mobile/15E148`, true)).toBe(false)
  const ipad = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)'
  expect(insideAnApp(ipad, false)).toBe(true)
  expect(insideAnApp(`${ipad} Version/18.0 Safari/605.1.15`, false)).toBe(false)
  expect(insideAnApp('Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:130.0) Gecko/20100101 Firefox/130.0', false)).toBe(false)
  expect(insideAnApp(`${iphone} Version/18.0 Mobile/15E148 Safari/604.1`, false)).toBe(false)
  expect(insideAnApp(`${iphone} CriOS/130.0 Mobile/15E148 Safari/604.1`, false)).toBe(false)
  expect(insideAnApp('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36', false)).toBe(false)
})

it('Book next: the host books such a meeting for the guest, and only while signed in', async () => {
  await turn(true)
  const bookFor = { name: 'Rahul Verma', email: 'rahul@example.com', slug: type.slug }
  page({ bookFor })
  await toDetails()
  expect(screen.getByLabelText('Email')).toHaveValue('rahul@example.com')
  expect(document.body.textContent).not.toMatch(/sign in with Google/i)
  const session = localStorage.getItem('avasara-session')!
  await store.signOut()
  confirm()
  expect(await screen.findByText('Please sign in again.')).toBeInTheDocument()
  expect(screen.getByLabelText('Email')).toHaveValue('rahul@example.com')
  localStorage.setItem('avasara-session', session)
  confirm()
  expect(await screen.findByRole('heading', { name: 'Booked for Rahul' }, { timeout: 3000 })).toBeInTheDocument()
  expect((await store.listMyBookings())[0]).toMatchObject({ guestEmail: 'rahul@example.com', guestVerified: false, source: 'host' })
})

async function editor() {
  const host = (await store.currentHost())!
  render(<MemoryRouter><HostAreaContext value={{ host, setHost: () => {} }}><Meetings /></HostAreaContext></MemoryRouter>)
  await act(async () => {})
  fireEvent.click(screen.getByRole('button', { name: 'Edit Demo class' }))
  fireEvent.click(screen.getByRole('button', { name: /^Booking rules/ }))
}
const box = () => screen.queryByRole('checkbox', { name: 'Guests must sign in with Google' })

it('the switch: off at first, last in Booking rules, named in the closed row, saved', async () => {
  await editor()
  expect(box()).not.toBeChecked()
  expect(box()).toHaveAccessibleDescription('Turn this on if you get fake bookings; some guests will leave instead of signing in.')
  const rules = screen.getByRole('button', { name: /^Booking rules/ })
  expect(rules).not.toHaveTextContent('Google sign-in')
  fireEvent.click(box()!)
  expect(rules).toHaveTextContent('Google sign-in')
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  await waitFor(async () => expect((await store.currentHost())!.eventTypes[0].guestGoogle).toBe(true))
})
it('no switch before the database has it, or in a build without Google', async () => {
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '')
  await editor()
  expect(box()).toBeNull()
})
it('no switch before 0016', async () => {
  store.schema = async () => 15
  await editor()
  expect(box()).toBeNull()
})
