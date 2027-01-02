import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AvasaraError } from '@core/model.ts'
import { LocalStore } from '@/data/local-store'
import { setStore } from '@/data/store'
import { BookingPage } from './BookingPage'

// Monday 4 Jan 2027, 08:00 in Kolkata. Priya works 09:30–13:00 and 14:30–19:30 IST; 2 h notice.
const NOW = new Date('2027-01-04T02:30:00Z')

function renderAt(path = '/u/priya') {
  // StrictMode like the real app (main.tsx): it mounts, unmounts and remounts, which catches stale-flag bugs.
  return render(
    <StrictMode>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/u/:handle" element={<BookingPage now={NOW} />} />
        </Routes>
      </MemoryRouter>
    </StrictMode>,
  )
}

async function openIntro() {
  fireEvent.click(await screen.findByRole('button', { name: /Intro call/ }))
  return within(await screen.findByRole('group', { name: 'Morning times' }))
}

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('avasara-guest-tz', 'Asia/Kolkata')
  setStore(new LocalStore({ now: () => NOW }))
})
afterEach(() => {
  vi.useRealTimers()
  setStore(null)
})

describe('BookingPage', () => {
  it('the browser tab names the host', async () => {
    renderAt()
    await screen.findByText('Tony Stark')
    await waitFor(() => expect(document.title).toBe('Book a time with Tony Stark | Avasara'))
  })

  it('in person: promises the address before booking, and shows it after', async () => {
    const store = new LocalStore({ now: () => NOW })
    setStore(store)
    await store.signIn()
    const { eventTypes: [visit] } = await store.completeSetup({ name: 'Anita Rao', handle: 'anita', timeZone: 'Asia/Kolkata', weekly: [{ weekday: 1, start: '12:00', end: '15:00' }], firstEvent: { title: 'Visit', durationMin: 30, meeting: 'In person' } })
    await store.saveEventType({ ...visit, address: '12 MG Road, Pune' })
    renderAt('/u/anita')
    fireEvent.click((await screen.findAllByRole('button', { name: /^12:00/ }))[0])
    expect(screen.getAllByText('You get the address after you book.').length).toBeGreaterThan(0)
    expect(document.body.textContent).not.toContain('MG Road')
    fireEvent.click(screen.getByRole('button', { name: /^Continue/ }))
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Rahul Verma' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'rahul@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm booking' }))
    expect(await screen.findByText('12 MG Road, Pune')).toBeInTheDocument()
    expect(screen.queryByText('You get the address after you book.')).toBeNull()
    expect(screen.getByRole('link', { name: 'Open in Maps' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Add to Google Calendar/ })).toHaveAttribute('href', expect.stringContaining('location=12+MG+Road'))
  })

  it('unknown link explains itself', async () => {
    renderAt('/u/nobody')
    expect(await screen.findByRole('heading', { name: 'No booking page here yet' })).toBeInTheDocument()
  })

  it('books end to end and the booked time disappears', async () => {
    renderAt()
    const morning = await openIntro()
    expect(screen.getByRole('button', { name: 'Pick a time to continue' })).toBeDisabled()
    fireEvent.click(morning.getAllByRole('button')[0])
    fireEvent.click(screen.getByRole('button', { name: /^Continue/ }))
    expect(screen.getByRole('heading', { name: 'Your details' })).toBeInTheDocument()

    // Empty form shows errors and focuses the first problem.
    fireEvent.click(screen.getByRole('button', { name: 'Confirm booking' }))
    expect(screen.getByText('Enter your name.')).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveFocus()

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Win www.x.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm booking' }))
    expect(screen.getByText('Enter your name without a link.')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Rahul Verma' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'rahul@example' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm booking' }))
    expect(screen.getByText(/Enter an email like/)).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'rahul@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm booking' }))
    expect(screen.getByRole('button', { name: 'Booking…' })).toBeDisabled()

    expect(await screen.findByRole('heading', { name: "You're booked" })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Add to Google Calendar/ })).toHaveAttribute('href', expect.stringContaining('calendar.google.com'))
    expect(localStorage.getItem('avasara-db')).toContain('rahul@example.com')

    fireEvent.click(screen.getByRole('button', { name: 'Book another time' }))
    const first = within(await screen.findByRole('group', { name: 'Morning times' })).getAllByRole('button')[0]
    expect(first).not.toHaveTextContent(/^10:00/)
  })

  it('if the time is taken meanwhile, says so, returns to times and keeps the details', async () => {
    renderAt()
    const morning = await openIntro()
    fireEvent.click(morning.getAllByRole('button')[0])
    fireEvent.click(screen.getByRole('button', { name: /^Continue/ }))
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Rahul Verma' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'rahul@example.com' } })

    // Another guest books the same 10:00 slot first (another tab / device).
    await new LocalStore({ now: () => NOW }).createBooking({
      handle: 'priya', eventSlug: 'intro', start: new Date('2027-01-04T04:30:00Z'), guest: { name: 'Asha', email: 'asha@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm booking' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Someone just took that time. Pick another.')
    expect(screen.getByRole('heading', { name: 'Pick a time' })).toBeInTheDocument()
    fireEvent.click(within(await screen.findByRole('group', { name: 'Morning times' })).getAllByRole('button')[0])
    fireEvent.click(screen.getByRole('button', { name: /^Continue/ }))
    expect(screen.getByLabelText('Name')).toHaveValue('Rahul Verma')
  })

  it('if the answer is lost while booking, stays on the form; a "taken" on the retry says it was probably them', async () => {
    const store = new LocalStore({ now: () => NOW })
    const real = store.createBooking.bind(store)
    let tries = 0
    // First try: the booking is made but the answer never arrives (phone lost signal).
    store.createBooking = async (b) => {
      tries++
      if (tries === 1) { await real(b); throw new AvasaraError('AVA-9003', "Can't reach Avasara. Check your connection and try again.") }
      return real(b)
    }
    setStore(store)
    renderAt()
    const morning = await openIntro()
    fireEvent.click(morning.getAllByRole('button')[0])
    fireEvent.click(screen.getByRole('button', { name: /^Continue/ }))
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Rahul Verma' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'rahul@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm booking' }))

    expect(await screen.findByRole('alert')).toHaveTextContent("We couldn't hear back")
    expect(localStorage.getItem('avasara-events')).toContain('"name":"page_failed"')
    expect(screen.getByRole('heading', { name: 'Your details' })).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveValue('Rahul Verma')

    fireEvent.click(screen.getByRole('button', { name: 'Confirm booking' }))
    expect(await screen.findByText(/most likely by you a moment ago/)).toHaveTextContent('Check your email for the invite, or contact Tony, before booking again.')
    expect(tries).toBe(2)
  })

  it.each([
    ['Google Meet', undefined, /Tony will send you the meeting link\./], ['Zoom', undefined, /Tony will send you the meeting link\./], ['Zoom', 'https://us02web.zoom.us/j/1', /^Join on Zoom$/],
  ])("a real page, %s, link %s: no invite promised, and says where the link is or who sends it", async (meeting, joinUrl, words) => {
    const store = new LocalStore({ now: () => NOW })
    Object.defineProperty(store, 'kind', { value: 'supabase' })
    const host = await store.getPublicHost('priya')
    store.getPublicHost = async () => ({ ...host!, eventTypes: host!.eventTypes.map((e) => ({ ...e, meeting })) })
    const real = store.createBooking.bind(store)
    store.createBooking = async (b) => ({ ...(await real(b)), joinUrl })
    setStore(store)
    renderAt()
    const morning = await openIntro()
    fireEvent.click(morning.getAllByRole('button')[0])
    fireEvent.click(screen.getByRole('button', { name: /^Continue/ }))
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('For details about this meeting.')
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Rahul Verma' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'rahul@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm booking' }))
    expect(await screen.findByText(words)).toBeInTheDocument()
  })

  it('a slow answer: says it is still loading after 5 seconds', async () => {
    const store = new LocalStore({ now: () => NOW })
    store.getPublicHost = () => new Promise(() => {})
    setStore(store)
    vi.useFakeTimers()
    renderAt()
    await act(() => vi.advanceTimersByTimeAsync(4_900))
    expect(screen.queryByText(/Still loading/)).toBeNull()
    await act(() => vi.advanceTimersByTimeAsync(200))
    expect(screen.getByText(/Still loading/)).toBeInTheDocument()
  })

  it('a paused host: says so plainly and offers no times', async () => {
    const store = new LocalStore({ now: () => NOW })
    const real = store.getPublicHost.bind(store)
    store.getPublicHost = async (h) => { const r = await real(h); return r && { ...r, paused: true } }
    setStore(store)
    renderAt()
    expect(await screen.findByRole('heading', { name: 'Booking is paused for now' })).toBeInTheDocument()
    expect(screen.getByText(/calendar needs reconnecting/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Intro call/ })).toBeNull()
  })

  it('prefills +91 for guests in India', async () => {
    renderAt()
    const morning = await openIntro()
    fireEvent.click(morning.getAllByRole('button')[0])
    fireEvent.click(screen.getByRole('button', { name: /^Continue/ }))
    expect(screen.getByLabelText('Phone (optional)')).toHaveValue('+91 ')
  })

  it('guest can change time zone and sees the host time', async () => {
    renderAt()
    fireEvent.click(await screen.findByRole('button', { name: /Coaching session/ }))
    expect(await screen.findByText('India Standard Time')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Change time zone' }))
    fireEvent.change(await screen.findByLabelText('Search time zones'), { target: { value: 'new york' } })
    fireEvent.click(screen.getByRole('button', { name: /New York/ }))
    expect(await screen.findByText(/Eastern Standard Time/)).toBeInTheDocument()
    expect(screen.getByText(/Tony is in India/)).toBeInTheDocument()
    expect(localStorage.getItem('avasara-guest-tz')).toBe('America/New_York')
  })

  it('if free times cannot load, says why and offers a retry (never a blank page)', async () => {
    const store = new LocalStore({ now: () => NOW })
    let fail = true
    const real = store.getFreeSlots.bind(store)
    store.getFreeSlots = (q) => (fail ? Promise.reject(new AvasaraError('AVA-9003', "Can't reach Avasara. Check your connection and try again.")) : real(q))
    setStore(store)
    renderAt()
    fireEvent.click(await screen.findByRole('button', { name: /Intro call/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent("Can't reach Avasara")
    fail = false
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('group', { name: 'Morning times' })).toBeInTheDocument()
  })

  it('if the host page cannot load, says so and retries', async () => {
    const store = new LocalStore({ now: () => NOW })
    let fail = true
    const real = store.getPublicHost.bind(store)
    store.getPublicHost = (h) => (fail ? Promise.reject(new TypeError('Failed to fetch')) : real(h))
    setStore(store)
    renderAt()
    expect(await screen.findByRole('heading', { name: "Can't open this page" })).toBeInTheDocument()
    fail = false
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('button', { name: /Intro call/ })).toBeInTheDocument()
  })
})
