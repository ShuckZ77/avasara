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

it('names the encrypted copy at GitHub, provider logs, what the browser keeps, and old link names', () => {
  render(<MemoryRouter><Privacy /></MemoryRouter>)
  const text = document.body.textContent!
  expect(text).toContain('Three service providers process it')
  expect(text).toMatch(/GitHub \(an encrypted copy of our database, made each night and deleted after 30 days\)/)
  expect(text).toContain('within 30 more days')
  expect(text).toMatch(/providers’ technical logs can hold the email address of a signed-in person for about a day/)
  expect(text).toMatch(/last 500 actions/)
  expect(text).toMatch(/random visit id/)
  expect(text).toMatch(/old link name.*12 months/)
})

it('says how to download and delete, as the app does it', () => {
  render(<MemoryRouter><Privacy /></MemoryRouter>)
  const text = document.body.textContent!.replace(/\s+/g, ' ')
  expect(text).toContain('“Delete my account” in Profile')
  expect(text).toContain('“Download my data” in Profile')
  expect(text).toMatch(/once all their meetings are over or cancelled/)
  expect(text).not.toMatch(/Hosts can ask us to delete their account/)
})

it.each([['/privacy', Privacy], ['/terms', Terms]] as const)('%s: the date on the page is the one in the sitemap', (path, Page) => {
  render(<MemoryRouter><Page /></MemoryRouter>)
  const shown = screen.getByText(/^Last updated/).textContent!.replace('Last updated ', '')
  expect(new Date(`${shown} UTC`).toISOString().slice(0, 10)).toBe(PUBLIC_PAGES[path].updated)
})
