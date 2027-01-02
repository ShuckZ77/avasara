import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { HostAccount } from '@core/model.ts'
import { HostAreaContext } from '@/hooks/useHostArea'
import { LocalStore } from '@/data/local-store'
import { Meetings } from './Meetings'
import { Setup } from './Setup'

let store: LocalStore
vi.mock('@/data/store', () => ({ getStore: () => store }))

const ZOOM = 'https://us02web.zoom.us/j/1'
const PILL = 'Zoom, Teams or other link'
beforeEach(async () => {
  localStorage.clear()
  store = new LocalStore()
  await store.signIn()
})
afterEach(cleanup)

const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })
const typeLink = (value: string) => fireEvent.change(screen.getByLabelText('Your meeting link'), { target: { value } })
const first = async () => (await store.currentHost())!.eventTypes[0]
const Home = () => <p>My Home {JSON.stringify(useLocation().state)}</p>
const inHostArea = (host: HostAccount) => render(<MemoryRouter><HostAreaContext value={{ host, setHost: () => {} }}><Meetings /></HostAreaContext></MemoryRouter>)

async function toLastStep() {
  render(<MemoryRouter initialEntries={['/setup']}><Routes><Route path="/setup" element={<Setup />} /><Route path="/app" element={<Home />} /></Routes></MemoryRouter>)
  fireEvent.change(await screen.findByLabelText('Your name'), { target: { value: 'Anita Rao' } })
  await screen.findByText('Available')
  fireEvent.click(button('Next'))
  fireEvent.click(button('Next'))
}

it('setup takes a Zoom link: the button waits for a full link, the host sees the name guests will see', async () => {
  await toLastStep()
  expect(screen.queryByLabelText('Your meeting link')).toBeNull()
  fireEvent.click(button(PILL))
  expect(button('Create my link').disabled).toBe(true)
  typeLink('http://zoom.us/j/1')
  expect(screen.getByText('Use a full link that starts with https://')).toBeTruthy()
  expect(button('Create my link').disabled).toBe(true)
  typeLink(` ${ZOOM} `)
  expect(screen.getByText('Guests will see: Zoom').getAttribute('role')).toBe('status')
  fireEvent.click(button('Create my link'))
  expect((await screen.findByText(/My Home/)).textContent).not.toContain('unsaved')
  expect(await first()).toMatchObject({ meeting: 'Zoom', joinLink: ZOOM })
})

it('the link could not be saved: the booking link still works, and both pages say what is missing', async () => {
  await toLastStep()
  fireEvent.click(button(PILL))
  typeLink(ZOOM)
  vi.spyOn(store, 'saveEventType').mockRejectedValue(new Error('offline'))
  fireEvent.click(button('Create my link'))
  expect((await screen.findByText(/My Home/)).textContent).toContain('"unsaved":["meeting link"]')
  const host = (await store.currentHost())!
  expect(host.setupComplete).toBe(true)
  expect(host.eventTypes[0]).toMatchObject({ meeting: 'Zoom', active: true })
  cleanup()
  inHostArea(host)
  expect(screen.getByText('No link yet')).toBeTruthy()
})

it('the editor names the place after the link, also for a meeting saved as "Online link" before', async () => {
  await store.completeSetup({ name: 'Anita Rao', handle: 'anita', timeZone: 'Asia/Kolkata', weekly: [{ weekday: 1, start: '10:00', end: '13:00' }], firstEvent: { title: 'Maths', durationMin: 30, meeting: 'Google Meet' } })
  const save = vi.spyOn(store, 'saveEventType')
  const host = await store.saveEventType({ ...(await first()), meeting: 'Online link', joinLink: ZOOM })
  inHostArea(host)
  fireEvent.click(button('Edit Maths'))
  expect(button(PILL).getAttribute('aria-pressed')).toBe('true')
  typeLink('https://teams.live.com/meet/1')
  expect(screen.getByText('Guests will see: Microsoft Teams')).toBeTruthy()
  expect(screen.getByText('Join: https://teams.live.com/meet/1')).toBeTruthy()
  fireEvent.click(button('Save changes'))
  await waitFor(() => expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ meeting: 'Microsoft Teams', joinLink: 'https://teams.live.com/meet/1' })))
  cleanup()

  inHostArea((await store.currentHost())!) // named places keep the pill on; another place drops the link
  fireEvent.click(button('Edit Maths'))
  expect(button(PILL).getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(button('Google Meet'))
  expect(screen.queryByLabelText('Your meeting link')).toBeNull()
  fireEvent.click(button('Save changes'))
  await waitFor(async () => expect(await first()).toMatchObject({ meeting: 'Google Meet' }))
  expect((await first()).joinLink).toBeUndefined()
})
