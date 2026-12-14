import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { LOADING_LINES } from '@/lib/fun'
import { PageLoading } from './PageLoading'

afterEach(() => window.history.replaceState(null, '', '/'))
const funShown = () => LOADING_LINES.some((l) => screen.queryByText(l))

describe('loading screen', () => {
  it('shows a fun line on the host side', () => {
    window.history.replaceState(null, '', '/#/app')
    render(<PageLoading label="Opening your dashboard…" />)
    expect(funShown()).toBe(true)
  })
  it("never on a real guest's booking page or private link (both link styles)", () => {
    for (const url of ['/#/u/anita', '/u/anita', '/b/11111111-2222-4333-8444-555555555555#tok']) {
      window.history.replaceState(null, '', url)
      const { unmount } = render(<PageLoading label="Loading…" />)
      expect(funShown()).toBe(false)
      unmount()
    }
  })
})
