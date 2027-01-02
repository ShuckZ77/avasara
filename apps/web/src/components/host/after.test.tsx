import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LocalStore } from '@/data/local-store'
import { setStore, type HostBooking } from '@/data/store'
import { HostAreaContext } from '@/hooks/useHostArea'
import { BookingPage } from '@/pages/BookingPage'
import { Dashboard } from '@/pages/Dashboard'
import { Bookings } from '@/pages/host/Bookings'
import { Insights } from '@/pages/host/Insights'

// Monday 4 January 2027, 9:30 AM in India.
const NOW = new Date('2027-01-04T04:00:00Z')
const H = 3_600_000
let n = 0
const booking = (hours: number, o: Partial<HostBooking> = {}): HostBooking => {
  const start = new Date(+NOW + hours * H)
  return { id: `b${n++}`, eventTitle: 'Demo class', durationMin: 30, meeting: 'Google Meet', guestName: 'Rahul Verma', guestEmail: 'rahul@example.com', guestPhone: '+91 98765 43210', start, end: new Date(+start + H / 2), status: 'confirmed', createdAt: new Date(0), attended: null, ...o }
}
let store: LocalStore
async function open(page: 'home' | 'bookings' | 'insights', list: HostBooking[]) {
  store.listMyBookings = async () => list
  const host = (await store.currentHost())!
  const Page = { home: Dashboard, bookings: Bookings, insights: Insights }[page]
  const Where = () => { const l = useLocation(); return <output data-testid="where">{l.pathname + l.search}</output> }
  return render(
    <StrictMode><MemoryRouter initialEntries={['/app']}>
      <HostAreaContext value={{ host, setHost: () => {} }}>
        <Routes><Route path="/app" element={<Page />} /><Route path="/u/:handle" element={<BookingPage />} /></Routes><Where />
      </HostAreaContext>
    </MemoryRouter></StrictMode>)
}
const past = async () => fireEvent.click(await screen.findByRole('tab', { name: /past/i }))
const waText = (a: HTMLElement) => new URL(a.getAttribute('href')!).searchParams.get('text')!

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  localStorage.clear()
  localStorage.setItem('avasara-guest-tz', 'America/New_York')
  store = new LocalStore({ now: () => NOW })
  setStore(store)
  await store.signIn()
  await store.completeSetup({ name: 'Anita Rao', handle: 'anita', timeZone: 'Asia/Kolkata', weekly: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, start: '12:00', end: '15:00' })), firstEvent: { title: 'Demo class', durationMin: 30, meeting: 'Google Meet' } })
})
afterEach(() => { setStore(null); vi.useRealTimers() })

describe('came or not', () => {
  it('saves at once, shows the mark, and offers another time after a miss', async () => {
    const mark = vi.spyOn(store, 'markAttended').mockResolvedValue()
    await open('bookings', [booking(-2)])
    await past()
    const ask = screen.getByRole('group', { name: 'Did Rahul Verma come?' })
    fireEvent.click(within(ask).getByRole('button', { name: "Didn't come" }))
    expect(mark).toHaveBeenCalledWith(expect.stringMatching(/^b/), false)
    expect(screen.queryByRole('group', { name: 'Did Rahul Verma come?' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Change whether Rahul Verma came' })).toHaveFocus()
    expect(await screen.findByText("Marked as didn't come")).toHaveAttribute('role', 'status')
    expect(waText(screen.getByRole('link', { name: 'Invite Rahul to pick another time' }))).toContain('we missed each other for our Demo class today')
    expect(screen.queryByRole('link', { name: /Say thank you/ })).toBeNull()
    expect(document.body.textContent).not.toMatch(/\bsent\b/i)
    // Change, then Clear: the question is back.
    fireEvent.click(screen.getByRole('button', { name: 'Change whether Rahul Verma came' }))
    expect(screen.getByRole('button', { name: 'Came' })).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(mark).toHaveBeenLastCalledWith(expect.anything(), null)
    expect(await screen.findByText('Mark cleared')).toBeInTheDocument()
    expect(screen.queryByText("Didn't come", { selector: 'span' })).toBeNull()
  })
  it('a failed save takes the mark back and says so', async () => {
    vi.spyOn(store, 'markAttended').mockRejectedValue(new Error('offline'))
    await open('bookings', [booking(-2)])
    await past()
    fireEvent.click(screen.getByRole('button', { name: 'Came' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save. Try again.")
    expect(screen.queryByText('Came', { selector: 'span' })).toBeNull()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Came' })).toHaveFocus())
  })
  it('a meeting that is running can be marked and has no Remind; one to come has Remind and no question', async () => {
    await open('bookings', [booking(-0.1, { guestName: 'Priya Shah' }), booking(3)])
    expect(await screen.findByRole('group', { name: 'Did Priya Shah come?' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Remind Priya/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Cancel booking with Priya Shah' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Remind Rahul Verma on WhatsApp' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Did Rahul Verma come?' })).toBeNull()
  })
  it('a meeting that starts while the page is open: the question comes, Remind goes', async () => {
    await open('bookings', [booking(0.25)])
    expect(await screen.findByRole('link', { name: /^Remind/ })).toBeInTheDocument()
    vi.setSystemTime(+NOW + H / 2)
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    expect(screen.getByRole('group', { name: 'Did Rahul Verma come?' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /^Remind/ })).toBeNull()
  })
  it('nothing to mark before the database can keep it', async () => {
    await open('bookings', [booking(-2, { attended: undefined })])
    await past()
    expect(screen.getByText('Rahul Verma')).toBeInTheDocument()
    expect(screen.queryByText(/Did Rahul come|not marked/)).toBeNull()
  })
  it('"Show only these" keeps a meeting in view after it is marked', async () => {
    vi.spyOn(store, 'markAttended').mockResolvedValue()
    await open('bookings', [booking(-2), booking(-3, { guestName: 'Priya Shah', attended: true }), booking(-15 * 24, { guestName: 'Old Friend' })])
    await past()
    expect(screen.getByText('1 meeting not marked yet.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Show only these' }))
    expect(screen.queryByText('Priya Shah')).toBeNull()
    expect(screen.queryByText('Old Friend')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Came' }))
    expect(await screen.findByText('All marked.')).toBeInTheDocument()
    expect(screen.getByText('Rahul Verma')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Show all' }))
    expect(screen.getByText('Priya Shah')).toBeInTheDocument()
  })
})

describe('today and tomorrow on My Home', () => {
  const card = async () => within(await screen.findByRole('region', { name: /Today and tomorrow/ }))
  it('12 people tomorrow: three at first, all with Remind after one tap', async () => {
    await open('home', [booking(-0.1, { guestName: 'Running Now' }), ...Array.from({ length: 12 }, (_, i) => booking(24 + i / 2)), booking(72)])
    const c = await card()
    expect(await c.findByText('Running Now')).toBeInTheDocument()
    expect(c.getAllByRole('link', { name: /^Remind/ })).toHaveLength(3) // not the one that has started
    expect(c.getByText(/^Next after that: Thu/)).toBeInTheDocument()
    fireEvent.click(c.getByRole('button', { name: '9 more tomorrow' }))
    expect(c.getAllByRole('link', { name: /^Remind/ })).toHaveLength(12)
  })
  it('left open overnight: asks again, so a new guest is there and one who cancelled is not', async () => {
    await open('home', [booking(30, { guestName: 'Cancels Tonight' })])
    const c = await card()
    expect(await c.findByText('Cancels Tonight')).toBeInTheDocument()
    vi.setSystemTime(+NOW + 24 * H)
    store.listMyBookings = async () => [booking(31, { guestName: 'Booked Tonight' })]
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    expect(await c.findByText('Booked Tonight')).toBeInTheDocument()
    expect(c.queryByText('Cancels Tonight')).toBeNull()
    expect(c.getByRole('heading', { name: 'Today' })).toBeInTheDocument()
    // No connection: the list stays, without an error.
    vi.setSystemTime(+NOW + 25 * H)
    store.listMyBookings = async () => { throw new Error('offline') }
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')) })
    expect(c.getByText('Booked Tonight')).toBeInTheDocument()
    expect(c.queryByRole('alert')).toBeNull()
  })
  it('after a tap: when it was opened, never "sent", also after a reload', async () => {
    const list = [booking(3)]
    const { unmount } = await open('home', list)
    fireEvent.click(await screen.findByRole('link', { name: 'Remind Rahul Verma on WhatsApp' }))
    expect(screen.getByText(/^Opened 9:30/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Again: remind Rahul Verma on WhatsApp' })).toHaveTextContent('Again')
    unmount()
    await open('home', list)
    expect(await screen.findByText(/^Opened 9:30/)).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/\bsent\b/i)
  })
  it.each([
    ['later bookings only', () => [booking(72)], /^Nothing today or tomorrow\. Next: Thu.*9:30/],
    ['only old ones', () => [booking(-72)], 'Nothing coming up. Share your link to get the next one.'],
    ['none at all', () => [], 'No bookings yet. Share your link to get the first one.'],
  ] as [string, () => HostBooking[], string | RegExp][])('empty, with %s', async (_n, list, words) => {
    await open('home', list())
    expect(await (await card()).findByText(words)).toBeInTheDocument()
  })
})

describe('offer times', () => {
  it('up to three free times from the slot engine, in a text that says they are not held', async () => {
    await open('home', [])
    fireEvent.click(await screen.findByRole('button', { name: 'Offer times' }))
    const box = within(await screen.findByRole('region', { name: 'Offer times' }))
    const times = () => box.getByRole('group', { name: 'Afternoon times' }).querySelectorAll('button[aria-pressed]')
    await waitFor(() => expect(times().length).toBeGreaterThan(3))
    expect(box.queryByRole('link', { name: 'Open in WhatsApp' })).toBeNull()
    for (const i of [2, 0, 1]) fireEvent.click(times()[i])
    expect(box.getByText('3 of 3 picked')).toBeInTheDocument()
    const text = waText(box.getByRole('link', { name: 'Open in WhatsApp' }))
    expect(text).toMatch(/Mon 4 Jan, 12:00.*\n- Mon 4 Jan, 12:30.*\n- Mon 4 Jan, 1:00.*\n\(India Standard Time\)/)
    expect(text).toContain("I can't hold these times")
    expect(text).toMatch(/\/u\/anita\?src=whatsapp/)
    fireEvent.click(times()[3]) // a fourth
    expect(box.getByText('3 times is the most. Remove one to pick another.')).toBeInTheDocument()
    expect(box.getAllByRole('button', { name: /^Remove/ })).toHaveLength(3)
    fireEvent.click(box.getAllByRole('button', { name: /^Remove/ })[0])
    expect(box.getByText('2 of 3 picked')).toBeInTheDocument()
    expect((await store.getFreeSlots({ handle: 'anita', eventSlug: 'demo-class', from: NOW, to: new Date(+NOW + 24 * H) })).length).toBe(6) // nothing was held
  })
  it('a time that passes while the panel is open is no longer offered', async () => {
    await open('home', [])
    fireEvent.click(await screen.findByRole('button', { name: 'Offer times' }))
    const box = within(await screen.findByRole('region', { name: 'Offer times' }))
    fireEvent.click(await box.findByRole('button', { name: /^12:00/ }))
    fireEvent.click(box.getByRole('button', { name: /^12:30/ }))
    vi.setSystemTime(new Date('2027-01-04T06:45:00Z')) // 12:15 PM
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    expect(box.getByText('1 of 3 picked')).toBeInTheDocument()
    expect(waText(box.getByRole('link', { name: 'Open in WhatsApp' }))).not.toContain('12:00')
  })
  it('only what a guest could book: not a day off, nor a day that has its most bookings', async () => {
    const day = (d: number) => `2027-01-${String(d).padStart(2, '0')}`
    await store.setDaysOff([day(5)])
    const e = (await store.currentHost())!.eventTypes[0]
    await store.saveEventType({ ...e, dailyCap: 1 })
    await store.createBooking({ handle: 'anita', eventSlug: 'demo-class', start: new Date('2027-01-06T07:30:00Z'), guest: { name: 'Priya Shah', email: 'priya@example.com' } })
    await open('home', [])
    fireEvent.click(await screen.findByRole('button', { name: 'Offer times' }))
    const box = within(await screen.findByRole('region', { name: 'Offer times' }))
    expect(await box.findByRole('button', { name: /Tuesday.*(no|No)/ })).toBeInTheDocument()
    expect(box.getByRole('button', { name: /Wednesday.*(no|No)/ })).toBeInTheDocument()
    expect(box.queryByRole('button', { name: /Thursday.*(no|No)/ })).toBeNull()
  })
})

describe('after a meeting', () => {
  it('a thank-you with the link, which the host sends', async () => {
    await open('bookings', [booking(-2)])
    await past()
    expect(waText(screen.getByRole('link', { name: 'Say thank you to Rahul Verma on WhatsApp' }))).toMatch(/^Thank you for today, Rahul\. To book again: http.*\/u\/anita$/)
  })
  it('Book next: details filled in, a clean address, and a message for the guest at the end', async () => {
    const book = vi.spyOn(store, 'createBooking')
    await open('bookings', [booking(-2)])
    await past()
    fireEvent.click(screen.getByRole('link', { name: 'Book the next meeting with Rahul Verma' }))
    expect(await screen.findByText('Rahul Verma')).toBeInTheDocument()
    expect(screen.getByText(/^Booking for/)).toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/u\/anita$/)
    expect(await screen.findByText('India Standard Time')).toBeInTheDocument() // the host's own times, whatever this browser chose as a guest
    fireEvent.click((await screen.findAllByRole('button', { name: /^12:00/ }))[0])
    fireEvent.click(screen.getByRole('button', { name: /^Continue/ }))
    expect(screen.getByRole('heading', { name: "Rahul's details" })).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveValue('rahul@example.com')
    expect(screen.getByLabelText('Phone (optional)')).toHaveValue('+91 98765 43210')
    expect(screen.queryByText(/Your details are shared/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Confirm booking' }))
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Booked for Rahul' })).toHaveFocus(), { timeout: 3000 })
    expect(book.mock.calls[0][0]).toMatchObject({ source: 'host', eventSlug: 'demo-class' })
    expect(waText(screen.getByRole('link', { name: 'Tell Rahul on WhatsApp' })).replace(/\s/g, ' ')).toMatch(/^Hi Rahul, your next Demo class is on Mon 4 Jan, 12:00 PM \(India Standard Time\)\. To move or cancel: http.*\/b\//i)
    expect(screen.queryByText('Need to change it?')).toBeNull()
  })
  it('an ordinary guest gets none of this', async () => {
    render(<MemoryRouter initialEntries={['/u/anita']}><Routes><Route path="/u/:handle" element={<BookingPage />} /></Routes></MemoryRouter>)
    await screen.findByText('Pick a time')
    expect(screen.queryByText(/Booking for|Back to Bookings/)).toBeNull()
  })
})

it('Insights: who came, and a rate only from ten marks', async () => {
  const marked = (came: number, missed: number) => [...Array(came).fill(true), ...Array(missed).fill(false)].map((attended, i) => booking(-24 - i, { attended, createdAt: new Date(+NOW - 48 * H) }))
  const { unmount } = await open('insights', marked(3, 1))
  expect(await screen.findByText(/Mark 10 meetings to see a rate\./)).toBeInTheDocument()
  unmount()
  await open('insights', marked(8, 2))
  expect(await screen.findByText(/Didn't come: 2 of 10 marked meetings \(20%\)\./)).toBeInTheDocument()
})
