import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { LocalStore } from '@/data/local-store'
import { setStore } from '@/data/store'
import { BookingPage } from '@/pages/BookingPage'
import { MeetingAbout } from './MeetingAbout'

afterEach(() => setStore(null))

describe('meeting description', () => {
  it('shows nothing when empty, all of a short one, and folds a long one', () => {
    const { container, rerender } = render(<MeetingAbout text="  " />)
    expect(container).toBeEmptyDOMElement()
    rerender(<MeetingAbout text="Short." />)
    expect(screen.queryByRole('button')).toBeNull()
    rerender(<MeetingAbout text={'word '.repeat(60)} />)
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }))
    expect(screen.getByRole('button', { name: 'Show less' })).toHaveAttribute('aria-expanded', 'true')
  })
  it('guests see it even when the host offers only one meeting', async () => {
    localStorage.clear()
    const store = new LocalStore()
    setStore(store)
    await store.signIn()
    const host = await store.completeSetup({ name: 'Anita Rao', handle: 'anita', timeZone: 'Asia/Kolkata', weekly: [{ weekday: 1, start: '09:00', end: '17:00' }], firstEvent: { title: 'Yoga', durationMin: 30, meeting: 'Google Meet' } })
    await store.saveEventType({ ...host.eventTypes[0], description: 'Bring a mat.' })
    render(<MemoryRouter initialEntries={['/u/anita']}><Routes><Route path="/u/:handle" element={<BookingPage />} /></Routes></MemoryRouter>)
    expect((await screen.findAllByText('Bring a mat.')).length).toBeGreaterThan(0)
  })
})
