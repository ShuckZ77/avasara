import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { LocalStore } from '@/data/local-store'
import { setStore } from '@/data/store'
import { HostAreaContext } from '@/hooks/useHostArea'
import { Meetings } from './Meetings'

afterEach(() => { setStore(null); localStorage.clear(); vi.unstubAllGlobals() })
async function open(state?: object) {
  const store = new LocalStore()
  setStore(store)
  const host = await store.signIn()
  const meeting = { hostId: 'h', slug: 'demo-class', title: 'Demo class', durationMin: 30, meeting: 'Zoom' as const }
  const eventTypes = [{ ...meeting, id: 'e1', active: true }, { ...meeting, id: 'e2', slug: 'old', title: 'Old one', active: false }]
  render(<MemoryRouter initialEntries={[{ pathname: '/app/meetings', state }]}><HostAreaContext value={{ host: { ...host, profile: { ...host.profile, handle: 'anita' }, eventTypes }, setHost: () => {} }}><Meetings /></HostAreaContext></MemoryRouter>)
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
  await open({ edit: 'e1' })
  expect(screen.getByRole('form', { name: 'Edit meeting type' })).toBeTruthy()
  expect(screen.getByLabelText('Name')).toHaveProperty('value', 'Demo class')
})
