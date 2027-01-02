import { expect, it } from 'vitest'
import { applySeo, GUIDES, PUBLIC_PAGES, titleFor } from './seo'

it('every public page has its own title and description of a sensible length', () => {
  const pages = Object.values(PUBLIC_PAGES)
  expect(new Set(pages.map((p) => p.title)).size).toBe(pages.length)
  expect(new Set(pages.map((p) => p.description)).size).toBe(pages.length)
  for (const p of pages) {
    expect(p.title.length, p.title).toBeLessThanOrEqual(60)
    expect(p.description.length, p.description).toBeLessThanOrEqual(170)
  }
  expect(GUIDES).toHaveLength(6)
})

it('guide titles start with the words people search for', () => {
  const starts = { 'calendly-alternative': 'Free Calendly alternative', 'whatsapp-booking-link': 'WhatsApp appointment booking', 'tutors-and-coaches': 'Demo class booking link', 'doctors-and-clinics': 'Appointment booking link', 'appointment-messages': 'Appointment messages', 'google-calendar-booking-page': 'Google Calendar appointment schedule' }
  for (const [page, words] of Object.entries(starts)) expect(PUBLIC_PAGES[`/guides/${page}`].title.startsWith(words), page).toBe(true)
})

it('private pages get a plain title and no canonical address; public ones get theirs back', () => {
  const doc = document.implementation.createHTMLDocument('x')
  doc.head.innerHTML = '<title>x</title><meta name="description" content=""><link rel="canonical" href="https://site.example/guides/calendly-alternative">'
  const link = doc.querySelector('link')!
  applySeo('/u/anita', doc)
  expect(doc.title).toBe('Book a time | Avasara')
  expect(titleFor('/c/123/abc')).toBe('Your booking | Avasara')
  expect(titleFor('/b/123')).toBe('Your booking | Avasara')
  expect(link.hasAttribute('href')).toBe(false)
  applySeo('/privacy', doc)
  expect(link.getAttribute('href')).toBe('https://site.example/privacy')
})
