import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { App } from './App'

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

describe('App routes', () => {
  it('shows the landing page at /', async () => {
    renderAt('/')
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/booking link/i)
  })

  it('shows the 404 page for unknown routes', async () => {
    renderAt('/nothing')
    expect(await screen.findByRole('heading', { name: /does not exist/i })).toBeInTheDocument()
  })

  it('shows the sample host booking page', async () => {
    renderAt('/u/priya')
    expect(await screen.findByText('Tony Stark')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'What would you like to book?' })).toBeInTheDocument()
  })

  it('footer links to the real GitHub repo', async () => {
    renderAt('/')
    expect(await screen.findByRole('link', { name: 'Avasara on GitHub' })).toHaveAttribute('href', 'https://github.com/ShuckZ77/avasara')
    expect(screen.getByRole('img', { name: 'Flag of India' })).toBeInTheDocument()
    expect(screen.getByText(/^© \d{4} Avasara/)).toHaveTextContent(`© ${new Date().getFullYear()} Avasara`) // the year of this build
  })
})

describe('Stats page', () => {
  it('shows the funnel from recorded events', async () => {
    localStorage.setItem('avasara-events', JSON.stringify([
      { name: 'booking_page_opened', session: 'a', props: {}, ts: '', width: 'phone' },
      { name: 'booking_page_opened', session: 'b', props: {}, ts: '', width: 'phone' },
      { name: 'time_picked', session: 'a', props: {}, ts: '', width: 'phone' },
    ]))
    renderAt('/stats')
    expect(await screen.findByRole('heading', { name: 'Booking funnel' })).toBeInTheDocument()
    expect(screen.getByText(/50% of previous/)).toBeInTheDocument()
  })
})
