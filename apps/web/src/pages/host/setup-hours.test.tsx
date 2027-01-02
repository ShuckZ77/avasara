import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LocalStore } from '@/data/local-store'
import { track } from '@/lib/analytics'
import { Setup } from './Setup'

let store: LocalStore
vi.mock('@/data/store', () => ({ getStore: () => store }))
vi.mock('@/lib/analytics', async (real) => ({ ...(await real<object>()), track: vi.fn() }))
beforeEach(async () => { localStorage.clear(); store = new LocalStore(); await store.signIn() })
afterEach(cleanup)
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })
const pick = (name: string, value: string) => fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } })

it('setup saves two ranges a day in order, refuses an overlap, and counts days, not ranges', async () => {
  render(<MemoryRouter initialEntries={['/setup']}><Routes><Route path="/setup" element={<Setup />} /><Route path="/app" element={<p>My Home</p>} /></Routes></MemoryRouter>)
  fireEvent.change(await screen.findByLabelText('Your name'), { target: { value: 'Anita Rao' } })
  await screen.findByText('Available')
  fireEvent.click(button('Next'))
  fireEvent.click(button('Mornings and evenings'))
  pick('Monday, second hours, start', '10:00')
  expect(button('Next').disabled).toBe(true)
  pick('Monday, second hours, end', '09:30')
  pick('Monday, second hours, start', '07:00')
  pick('Monday, second hours, end', '09:00')
  fireEvent.click(button('Next'))
  fireEvent.click(button('Create my link'))
  await screen.findByText('My Home')
  const weekly = (await store.currentHost())!.availability.weekly
  expect(weekly).toHaveLength(10)
  expect(weekly.slice(0, 2)).toEqual([{ weekday: 1, start: '07:00', end: '09:00' }, { weekday: 1, start: '09:00', end: '12:00' }])
  expect(vi.mocked(track).mock.calls.find(([n]) => n === 'setup_completed')?.[1]).toMatchObject({ days_per_week: 5 })
})
