import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, it } from 'vitest'
import { PUBLIC_PAGES } from '@/lib/seo'
import { Privacy } from './Privacy'
import { Terms } from './Terms'

it('the privacy page never says Avasara uses Gmail or emails guests', () => {
  render(<MemoryRouter><Privacy /></MemoryRouter>)
  const text = document.body.textContent!
  expect(text).toContain('Avasara has no access to your Gmail')
  expect(text.match(/Gmail/g)).toHaveLength(1)
  expect(text).not.toMatch(/booking emails/i)
  expect(text).toContain('Google Calendar sends the invites')
})

it.each([['/privacy', Privacy], ['/terms', Terms]] as const)('%s: the date on the page is the one in the sitemap', (path, Page) => {
  render(<MemoryRouter><Page /></MemoryRouter>)
  const shown = screen.getByText(/^Last updated/).textContent!.replace('Last updated ', '')
  expect(new Date(`${shown} UTC`).toISOString().slice(0, 10)).toBe(PUBLIC_PAGES[path].updated)
})
