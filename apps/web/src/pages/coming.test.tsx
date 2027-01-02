import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { avaError } from '@/data/errors'
import { LocalStore } from '@/data/local-store'
import { setStore } from '@/data/store'
import { Coming } from './Coming'

// Monday 4 Jan 2027, 08:00 in Kolkata. Booked with Tony for Wednesday 10:00; the time limit is Tuesday 10:00.
const NOW = new Date('2027-01-04T02:30:00Z')
let store: LocalStore
let at = NOW
let id = ''

async function link() {
  return new URL((await store.comingLinks([id]))[id]).hash.slice(1)
}
async function open(path?: string) {
  render(<MemoryRouter initialEntries={[path ?? await link()]}><Routes><Route path="/c/:id/:token" element={<Coming />} /><Route path="/c/:id" element={<Coming />} /><Route path="/u/:handle" element={<p>Tony’s page</p>} /></Routes></MemoryRouter>)
}
const mine = async () => (await store.listMyBookings()).find((b) => b.id === id)!
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const confirmNo = async () => fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'I can’t come' }))

beforeEach(async () => {
  localStorage.clear()
  localStorage.setItem('avasara-guest-tz', 'Asia/Kolkata')
  at = NOW
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  store = new LocalStore({ now: () => at })
  setStore(store)
  await store.signIn()
  await store.completeSetup({ name: 'Anita Rao', handle: 'anita', timeZone: 'Asia/Kolkata', weekly: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, start: '09:00', end: '17:00' })), firstEvent: { title: 'Demo class', durationMin: 30, meeting: 'Google Meet' } })
  const [e] = (await store.currentHost())!.eventTypes
  id = (await store.createBooking({ handle: 'anita', eventSlug: e.slug, start: new Date('2027-01-06T04:30:00Z'), guest: { name: 'Rahul Verma', email: 'rahul@example.com', phone: '+91 98765 43210', notes: 'my note' } })).id
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); setStore(null) })

it('asks, with the focus on the heading; opening saves nothing and shows nothing private', async () => {
  await open()
  const h1 = await screen.findByRole('heading', { name: 'Are you still coming?' })
  await waitFor(() => expect(h1).toHaveFocus())
  expect(screen.getByText(/Wed.* 10:00\sAM · 30 min/i)).toBeInTheDocument()
  expect(screen.getByText('Times in India Standard Time')).toBeInTheDocument()
  expect(screen.getByText('Demo class with Anita Rao')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Yes, I’m coming' })).toBeEnabled()
  expect(document.body).not.toHaveTextContent(/rahul|98765|my note/i)
  expect((await mine())).toMatchObject({ status: 'confirmed', saidYes: false })
})

it('yes: says so, and the host sees it; opened again it still counts', async () => {
  await open()
  await screen.findByRole('heading', { name: 'Are you still coming?' })
  press('Yes, I’m coming')
  const h1 = await screen.findByRole('heading', { name: 'Thanks. Anita can see that you’re coming.' })
  await waitFor(() => expect(h1).toHaveFocus())
  expect(screen.getByRole('link', { name: 'Add to Google Calendar' })).toBeInTheDocument()
  expect((await mine()).saidYes).toBe(true)
  document.body.innerHTML = ''
  await open()
  expect(await screen.findByRole('heading', { name: 'You said you’re coming' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'I can’t come after all' })).toBeInTheDocument()
})

it('"I can’t come" asks first; after the time limit it still works and is marked late', async () => {
  at = new Date('2027-01-05T10:00:00Z')
  await open()
  await screen.findByRole('heading', { name: 'Are you still coming?' })
  press('I can’t come')
  const box = await screen.findByRole('dialog', { name: 'Give up this time?' })
  expect(box).toHaveTextContent(/10:00\sAM becomes free for others/i)
  fireEvent.click(within(box).getByRole('button', { name: 'Keep my booking' }))
  expect((await mine()).status).toBe('confirmed')
  press('I can’t come')
  await confirmNo()
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Your booking is cancelled' })).toHaveFocus())
  expect(screen.getByText('Anita can see this in Avasara.')).toBeInTheDocument()
  expect(await mine()).toMatchObject({ status: 'cancelled', lateCancel: true })
  fireEvent.click(screen.getByRole('link', { name: 'Pick another time' }))
  expect(await screen.findByText('Tony’s page')).toBeInTheDocument()
})

it('already cancelled, started, or a link that is not right', async () => {
  const good = await link()
  await open(good.replace(/.{4}$/, '0000'))
  expect(await screen.findByRole('heading', { name: 'This link isn’t valid' })).toBeInTheDocument()
  expect(screen.queryByRole('button')).toBeNull()
  document.body.innerHTML = ''
  at = new Date('2027-01-06T04:30:00Z')
  await open(good)
  expect(await screen.findByRole('heading', { name: 'This meeting has already started' })).toBeInTheDocument()
  expect(screen.getByText('Contact Anita if something is wrong.')).toBeInTheDocument()
  expect(screen.queryByRole('button')).toBeNull()
  document.body.innerHTML = ''
  await store.cancelBooking(id)
  await open(good)
  expect(await screen.findByRole('heading', { name: 'This booking is already cancelled' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Pick another time' })).toBeInTheDocument()
})

it('started or cancelled while the page was open: says so instead of an error', async () => {
  await open()
  await screen.findByRole('heading', { name: 'Are you still coming?' })
  at = new Date('2027-01-06T04:30:00Z')
  press('Yes, I’m coming')
  await waitFor(() => expect(screen.getByRole('heading', { name: 'This meeting has already started' })).toHaveFocus())
})

it('a phone whose clock is ahead can still answer: the server says what has started', async () => {
  vi.setSystemTime(new Date('2027-01-07T00:00:00Z'))
  const path = await link()
  await open(path)
  expect(await screen.findByRole('button', { name: 'Yes, I’m coming' })).toBeInTheDocument()
})

it('the host moved it while the page was open: the new time, and nothing saved', async () => {
  await open()
  await screen.findByRole('heading', { name: 'Are you still coming?' })
  await store.moveMyBooking(id, new Date('2027-01-07T05:30:00Z'))
  press('I can’t come')
  await confirmNo()
  expect(await screen.findByRole('alert')).toHaveTextContent('The time has changed, so nothing was saved.')
  expect(screen.getByText(/Thu.* 11:00\sAM/i)).toBeInTheDocument()
  expect(await mine()).toMatchObject({ status: 'confirmed', saidYes: false })
  press('Yes, I’m coming')
  expect(await screen.findByRole('heading', { name: /^Thanks\./ })).toBeInTheDocument()
})

it('moved away and back: the old yes does not count again', async () => {
  const token = (await link()).split('/').pop()!
  await store.coming('yes', id, token, new Date('2027-01-06T04:30:00Z'))
  await store.moveMyBooking(id, new Date('2027-01-07T05:30:00Z'))
  await store.moveMyBooking(id, new Date('2027-01-06T04:30:00Z'))
  expect((await mine()).saidYes).toBe(false)
})

it('another link opened in the same tab: the first booking is not shown, and not answered, under it', async () => {
  const first = await link()
  const real = store.coming.bind(store)
  store.coming = async (what, which, ...a) => (which === 'other' ? new Promise(() => {}) : real(what, which, ...a))
  render(<MemoryRouter initialEntries={[first]}><Link to="/c/other#x">next</Link><Routes><Route path="/c/:id/:token" element={<Coming />} /><Route path="/c/:id" element={<Coming />} /></Routes></MemoryRouter>)
  await screen.findByRole('button', { name: 'Yes, I’m coming' })
  fireEvent.click(screen.getByRole('link', { name: 'next' }))
  expect(screen.queryByRole('button', { name: 'Yes, I’m coming' })).toBeNull()
  expect(screen.queryByText('Demo class with Anita Rao')).toBeNull()
})

it('the answer got lost: both buttons stay, and pressing again is safe', async () => {
  await open()
  await screen.findByRole('heading', { name: 'Are you still coming?' })
  const real = store.coming.bind(store)
  store.coming = async (...a) => { await real(...a); store.coming = real; throw avaError('AVA-9003') }
  press('Yes, I’m coming')
  expect(await screen.findByRole('alert')).toHaveTextContent('We couldn’t hear back. Press it again. It’s safe to repeat.')
  expect(screen.getByRole('button', { name: 'I can’t come' })).toBeEnabled()
  press('Yes, I’m coming')
  expect(await screen.findByRole('heading', { name: /^Thanks\./ })).toBeInTheDocument()
})

it('could not load: try again; one tap is sent once', async () => {
  const real = store.coming.bind(store)
  store.coming = async () => { throw avaError('AVA-9003') }
  const path = await link()
  await open(path)
  const again = await screen.findByRole('button', { name: /try again/i })
  let sent = 0
  store.coming = async (...a) => { if (a[0] === 'yes') sent++; await Promise.resolve(); return real(...a) }
  fireEvent.click(again)
  const yes = await screen.findByRole('button', { name: 'Yes, I’m coming' })
  fireEvent.click(yes)
  await waitFor(() => expect(yes).toBeDisabled())
  fireEvent.click(yes)
  await screen.findByRole('heading', { name: /^Thanks\./ })
  expect(sent).toBe(1)
})
