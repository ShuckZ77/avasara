import { act, fireEvent, screen } from '@testing-library/react'
import { beforeAll, expect, it, vi } from 'vitest'

const scrolls: unknown[][] = []
beforeAll(async () => {
  window.scrollTo = (...at: unknown[]) => { scrolls.push(at) }
  window.location.hash = '#/privacy'
  document.body.innerHTML = '<div id="root"></div>'
  await act(async () => { await import('./main') })
})

it('the first page keeps the reader where they are; the next page starts at the top', async () => {
  await screen.findByRole('heading', { name: 'Privacy Policy' })
  expect(scrolls).toEqual([])
  fireEvent.click(screen.getAllByRole('link', { name: /^Terms/ })[0])
  await screen.findByRole('heading', { name: 'Terms of Use' })
  expect(scrolls).toEqual([[0, 0]])
})

it('a page file that fails to load: offline keeps the page and the one reload for later; online reloads once', () => {
  const failed = () => { const e = new Event('vite:preloadError', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented }
  vi.spyOn(console, 'error').mockImplementation(() => {}) // jsdom can't reload
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  expect(failed()).toBe(false)
  expect(sessionStorage.getItem('avasara-reloaded-at')).toBeNull()
  online.mockReturnValue(true)
  expect(failed()).toBe(true)
  expect(failed()).toBe(false)
})
