import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { LocalStore } from '@/data/local-store'
import { setStore } from '@/data/store'
import { HostShell } from '@/components/host/HostShell'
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
  it('a tapped alert after the session ended: signing in leads to that booking', async () => {
    const store = new LocalStore(), signIn = store.signIn.bind(store)
    let host: Awaited<ReturnType<typeof signIn>> | null = null
    store.currentHost = async () => host
    store.signIn = async () => (host = { ...await signIn(), setupComplete: true })
    setStore(store)
    const Where = () => { const l = useLocation(); return <p>{l.pathname + l.search}</p> }
    render(
      <MemoryRouter initialEntries={['/app/bookings?b=b1']}>
        <Routes><Route element={<HostShell />}><Route path="/app/bookings" element={<Where />} /></Route><Route path="/login" element={<Login />} /></Routes>
      </MemoryRouter>,
    )
    const button = await screen.findByRole('button', { name: 'Continue with Google' })
    await waitFor(() => expect(button).toBeEnabled())
    fireEvent.click(button)
    expect(await screen.findByText('/app/bookings?b=b1')).toBeInTheDocument()
  })
})
