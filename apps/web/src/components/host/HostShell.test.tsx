import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { LocalStore } from '@/data/local-store'
import { setStore } from '@/data/store'
import { HostShell } from './HostShell'

const order: string[] = []
vi.mock('@/lib/push', () => ({ forgetDevice: async () => { order.push('alerts off') } }))
afterEach(() => { setStore(null); localStorage.clear() })

it('signing out turns alerts off on this device first, while the session still works', async () => {
  const store = new LocalStore()
  const h = await store.signIn()
  store.currentHost = async () => ({ ...h, setupComplete: true })
  store.signOut = async () => { order.push('signed out') }
  setStore(store)
  render(<MemoryRouter initialEntries={['/app']}><Routes><Route path="/app" element={<HostShell />} /><Route path="/" element={<p>Front page</p>} /></Routes></MemoryRouter>)
  fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))
  await waitFor(() => expect(screen.getByText('Front page')).toBeInTheDocument())
  expect(order).toEqual(['alerts off', 'signed out'])
})
