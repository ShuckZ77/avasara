import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { LocalStore } from '@/data/local-store'
import { setStore } from '@/data/store'
import { Login } from './Login'

afterEach(() => { setStore(null); localStorage.clear() })

describe('Login', () => {
  it('already signed in: a calm "Opening your dashboard" instead of flashing the sign-in form', async () => {
    localStorage.setItem('avasara-session', 'someone')
    const store = new LocalStore()
    store.currentHost = () => new Promise(() => {}) // still checking
    setStore(store)
    render(<MemoryRouter><Login /></MemoryRouter>)
    expect(screen.getByRole('status')).toHaveTextContent('Opening your dashboard')
    expect(screen.queryByRole('button', { name: 'Continue with Google' })).toBeNull()
  })
  it('signed out: the sign-in form right away', async () => {
    setStore(new LocalStore())
    render(<MemoryRouter><Login /></MemoryRouter>)
    expect(await screen.findByRole('button', { name: 'Continue with Google' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument() // screen readers jump by headings
    expect(screen.getByText(/Next, you can connect your calendar/)).toBeInTheDocument() // signing in alone does not connect it
  })
})
