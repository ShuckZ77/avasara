import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import type { HostAccount } from '@core/model.ts'
import { LocalStore } from '@/data/local-store'
import { setStore } from '@/data/store'
import { HostAreaContext } from '@/hooks/useHostArea'
import { Meetings } from './Meetings'

afterEach(() => { setStore(null); localStorage.clear(); vi.unstubAllGlobals() })
async function open(state?: object, more: object = {}, fresh?: () => Promise<HostAccount | null>) {
  const store = new LocalStore()
  setStore(store)
  const host = await store.signIn()
  const meeting = { hostId: 'h', slug: 'demo-class', title: 'Demo class', durationMin: 30, meeting: 'Zoom', ...more }
  const eventTypes = [{ ...meeting, id: 'e1', active: true }, { ...meeting, id: 'e2', slug: 'old', title: 'Old one', active: false }]
  if (fresh) store.currentHost = fresh
  const setHost = vi.fn()
  render(<MemoryRouter initialEntries={[{ pathname: '/app/meetings', state }]}><HostAreaContext value={{ host: { ...host, profile: { ...host.profile, handle: 'anita' }, eventTypes }, setHost }}><Meetings /></HostAreaContext></MemoryRouter>)
  return { host: { ...host, eventTypes }, setHost }
}

it('copies a link that opens one meeting; a paused one has none', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
  await open()
  fireEvent.click(screen.getByRole('button', { name: 'Copy link for Demo class' }))
  expect(await screen.findByText('Copied')).toBeTruthy()
  expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/\/u\/anita\?meeting=demo-class$/))
  expect(screen.queryByRole('button', { name: 'Copy link for Old one' })).toBeNull()
})

it('My Home can open one meeting to complete', async () => {
  await open({ edit: 'e1', field: 'link' })
  expect(screen.getByRole('form', { name: 'Edit meeting type' })).toBeTruthy()
  expect(screen.getByLabelText('Name')).toHaveProperty('value', 'Demo class')
  expect(document.activeElement).toBe(screen.getByLabelText('Your meeting link'))
})

it('private details that did not load are not called missing, and are loaded again before the editor opens', async () => {
  const fresh = vi.fn().mockResolvedValueOnce(null)
  const { host, setHost } = await open(undefined, { detailsUnknown: true }, fresh)
  expect(screen.queryByText('No link yet')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Edit Demo class' }))
  await screen.findByText(/Demo class could not be opened/)
  expect(screen.queryByRole('form')).toBeNull()
  const loaded = { ...host, eventTypes: host.eventTypes.map((e) => ({ ...e, detailsUnknown: undefined, joinLink: 'https://zoom.us/j/1' })) }
  fresh.mockResolvedValue(loaded)
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByLabelText('Your meeting link')).toHaveProperty('value', 'https://zoom.us/j/1')
  expect(setHost).toHaveBeenCalledWith(loaded)
})
