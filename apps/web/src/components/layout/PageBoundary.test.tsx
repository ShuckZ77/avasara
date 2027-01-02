import { act, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { PageBoundary } from './PageBoundary'

afterEach(() => vi.restoreAllMocks())

it('offline: says so, and offers the reload only once the connection is back', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const Crash = (): never => { throw new TypeError('Failed to fetch dynamically imported module') }
  render(<PageBoundary at="/terms"><Crash /></PageBoundary>)
  expect(screen.getByRole('heading', { name: "You're offline" })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Reload page' })).toBeDisabled()
  online.mockReturnValue(true)
  act(() => { window.dispatchEvent(new Event('online')) })
  expect(screen.getByRole('button', { name: 'Reload page' })).toBeEnabled()
})
