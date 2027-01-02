import { act, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import * as analytics from '@/lib/analytics'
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

it('counts the crash and links to help; a crash inside counting still shows this page', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const track = vi.spyOn(analytics, 'track').mockImplementation(() => { throw new Error('analytics broke') })
  const Crash = (): never => { throw new Error('boom') }
  render(<PageBoundary at="/terms"><Crash /></PageBoundary>)
  expect(track).toHaveBeenCalledWith('page_failed', { path: '/terms', code: 'crash' })
  expect(screen.getByRole('heading', { name: 'This page hit a problem' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Help and status' })).toHaveAttribute('href', expect.stringMatching(/\/status$/))
})
