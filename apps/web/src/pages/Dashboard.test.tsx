import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it } from 'vitest'
import { LocalStore } from '@/data/local-store'
import { setStore } from '@/data/store'
import { HostAreaContext } from '@/hooks/useHostArea'
import { Dashboard } from './Dashboard'

afterEach(() => { setStore(null); localStorage.clear() })

it.each([
  [['meeting link'], "We couldn't save your meeting link. Add it in Meetings."],
  [['notice and break'], "We couldn't save your notice and break. Add them in Meetings."],
  [['address', 'notice and break'], "We couldn't save your address, notice and break. Add them in Meetings."],
])('after setup, says when %s could not be saved', async (unsaved, words) => {
  const store = new LocalStore()
  setStore(store)
  const host = await store.signIn()
  render(<MemoryRouter initialEntries={[{ pathname: '/app', state: { welcome: true, unsaved } }]}><HostAreaContext.Provider value={{ host, setHost: () => {} }}><Dashboard /></HostAreaContext.Provider></MemoryRouter>)
  expect(screen.getByRole('heading', { name: 'Your link is ready' })).toBe(document.activeElement)
  expect(screen.getByRole('alert').textContent).toBe(words)
})

it('offers WhatsApp once: in the next step, or in the link card after "Later"', async () => {
  const store = new LocalStore()
  setStore(store)
  const host = await store.signIn()
  render(<MemoryRouter><HostAreaContext.Provider value={{ host, setHost: () => {} }}><Dashboard /></HostAreaContext.Provider></MemoryRouter>)
  const later = await screen.findByRole('button', { name: 'Later' })
  const share = () => screen.getAllByRole('link', { name: 'Share on WhatsApp' }).map((a) => a.closest('section')!.getAttribute('aria-label'))
  expect(share()).toEqual(['Next step'])
  fireEvent.click(later)
  expect(share()).toEqual([null])
})
