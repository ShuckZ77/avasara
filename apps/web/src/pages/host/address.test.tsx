import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { HostAccount } from '@core/model.ts'
import { HostAreaContext } from '@/hooks/useHostArea'
import { LocalStore } from '@/data/local-store'
import { Meetings } from './Meetings'
import { Profile } from './Profile'
import { Setup } from './Setup'

let store: LocalStore
let schema = 16
vi.mock('@/data/store', () => ({ getStore: () => store }))

const weekly = [{ weekday: 1, start: '10:00', end: '13:00' }]
beforeEach(async () => {
  localStorage.clear()
  schema = 16
  store = new LocalStore()
  store.schema = async () => schema
  await store.signIn()
})
afterEach(cleanup)

const finishSetup = (meeting: string) => store.completeSetup({ name: 'Anita Rao', handle: 'anita', timeZone: 'Asia/Kolkata', weekly, firstEvent: { title: 'Maths', durationMin: 30, meeting } })
const inHostArea = (host: HostAccount, page: React.ReactNode) => render(<MemoryRouter><HostAreaContext value={{ host, setHost: () => {} }}>{page}</HostAreaContext></MemoryRouter>)
const first = async () => (await store.currentHost())!.eventTypes[0]

async function toLastStep() {
  render(<MemoryRouter initialEntries={['/setup']}><Routes><Route path="/setup" element={<Setup />} /><Route path="/app" element={<p>My Home</p>} /></Routes></MemoryRouter>)
  fireEvent.change(await screen.findByLabelText('Your name'), { target: { value: 'Anita Rao' } })
  await screen.findByText('Available')
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
}

it('setup asks where you meet for an in-person meeting, and saves it', async () => {
  await toLastStep()
  expect(screen.queryByLabelText('Where do you meet?')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Doctor visit' }))
  const field = screen.getByLabelText('Where do you meet?')
  fireEvent.click(screen.getByRole('button', { name: 'Create my link' }))
  expect(screen.getByRole('alert').textContent).toBe('Say where you meet, or pick another place.')
  expect(document.activeElement).toBe(field)
  expect((await store.currentHost())!.setupComplete).toBe(false)
  fireEvent.change(field, { target: { value: '12 MG Road' } })
  fireEvent.click(screen.getByRole('button', { name: 'Create my link' }))
  await screen.findByText('My Home')
  expect(await first()).toMatchObject({ meeting: 'In person', address: '12 MG Road' })
})

it('before the database can keep an address, in person works as it always did', async () => {
  schema = 14
  await toLastStep()
  fireEvent.click(screen.getByRole('button', { name: 'In person' }))
  expect(screen.queryByLabelText('Where do you meet?')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Create my link' }))
  await screen.findByText('My Home')
  cleanup()
  inHostArea((await store.currentHost())!, <Meetings />)
  await waitFor(() => expect(screen.getByText(/In person/)).toBeTruthy())
  expect(screen.queryByText('No address yet')).toBeNull()
})

it('an older in-person meeting shows that its address is missing, and can still be saved without one', async () => {
  inHostArea(await finishSetup('In person'), <Meetings />)
  await screen.findByText('No address yet')
  const save = vi.spyOn(store, 'saveEventType')
  fireEvent.click(screen.getByRole('button', { name: 'Edit Maths' }))
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
})

it('moving a meeting to in person needs an address, and the invite preview shows it', async () => {
  inHostArea(await finishSetup('Google Meet'), <Meetings />)
  await waitFor(() => {}) // the version answer
  const save = vi.spyOn(store, 'saveEventType')
  fireEvent.click(screen.getByRole('button', { name: 'Edit Maths' }))
  fireEvent.click(screen.getByRole('button', { name: 'In person' }))
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  expect(screen.getByText('Say where you meet, or pick another place.')).toBeTruthy()
  expect(save).not.toHaveBeenCalled()
  fireEvent.change(screen.getByLabelText('Where do you meet?'), { target: { value: '12 MG Road' } })
  expect(screen.queryByRole('button', { name: /^Message in the invite/, expanded: true })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /^Message in the invite/ }))
  expect(screen.getByText('Where: 12 MG Road')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ address: '12 MG Road' })))
})

it.each([[14, /Someone else could take the old name/], [15, /Nobody else can take the old name for 12 months/]])('database %i: the link warning says what happens to the old name', async (v, words) => {
  schema = v
  inHostArea(await finishSetup('Google Meet'), <Profile />)
  fireEvent.change(screen.getByLabelText('Link name'), { target: { value: 'anita-new' } })
  expect((await screen.findByText(/old link .*will stop working/)).textContent).toMatch(words)
})
