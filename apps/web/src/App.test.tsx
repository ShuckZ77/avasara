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
  it('shows the landing page at /', () => {
    renderAt('/')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/booking link/i)
  })

  it('shows the 404 page for unknown routes', () => {
    renderAt('/nothing')
    expect(screen.getByRole('heading', { name: /does not exist/i })).toBeInTheDocument()
  })

  it('shows the sample host booking page', () => {
    renderAt('/u/priya')
    expect(screen.getByText('Priya Sharma')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'What would you like to book?' })).toBeInTheDocument()
  })

  it('footer links to the real GitHub repo', () => {
    renderAt('/')
    expect(screen.getByRole('link', { name: /Open source on GitHub/ })).toHaveAttribute('href', 'https://github.com/ShuckZ77/avasara')
    expect(screen.getByRole('img', { name: 'Flag of India' })).toBeInTheDocument()
  })
})
