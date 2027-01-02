import { beforeEach, expect, it, vi } from 'vitest'
import { clearEvents, readEvents } from './analytics'
import { failCode, pageFailed, routePattern } from './page-failed'

const TOKEN = 'a'.repeat(32)
beforeEach(() => { clearEvents(); history.replaceState({ key: crypto.randomUUID() }, '') })

it('counts the kind of failure and the kind of page, never the words or the address', () => {
  pageFailed(`/b/11111111-1111-4111-8111-111111111111/${TOKEN}`, failCode(new Error(`cannot read ${TOKEN} of rahul@example.com`)))
  expect(readEvents().map((e) => [e.name, e.props])).toEqual([['page_failed', { path: '/b/:id', code: 'crash' }]])
  expect(JSON.stringify(readEvents())).not.toMatch(/aaaa|rahul/)
})

it('tells a page file that could not be loaded from a crash', () => {
  for (const words of ['Failed to fetch dynamically imported module: https://x/assets/A.js', 'error loading dynamically imported module', 'Importing a module script failed.', 'Unable to preload CSS for /assets/x.css']) expect(failCode(new TypeError(words)), words).toBe('chunk')
  for (const odd of [new Error('x is undefined'), null, 'text']) expect(failCode(odd)).toBe('crash')
})

it('once per page view, and not while offline', () => {
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  pageFailed('/u/anita', 'AVA-9003')
  expect(readEvents()).toHaveLength(0)
  online.mockRestore()
  pageFailed('/u/anita', 'AVA-9003'); pageFailed('/u/anita', 'AVA-9003')
  expect(readEvents()).toHaveLength(1)
  history.pushState({ key: 'next' }, '')
  pageFailed('/u/anita', 'AVA-9003')
  expect(readEvents()).toHaveLength(2)
})

it('route patterns hold no name and no id', () => {
  expect(['/u/anita', `/c/1111/${TOKEN}`, '/app/bookings/1111/move', '/app/hours', '/status', '/secret'].map(routePattern)).toEqual(['/u/:handle', '/c/:id', '/app/bookings/:id/move', '/app/hours', '/status', '404'])
})
