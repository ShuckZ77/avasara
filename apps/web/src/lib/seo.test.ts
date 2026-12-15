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
  expect(GUIDES).toHaveLength(4)
})

it('private pages get a plain title and no canonical address; public ones get theirs back', () => {
  const doc = document.implementation.createHTMLDocument('x')
  doc.head.innerHTML = '<title>x</title><meta name="description" content=""><link rel="canonical" href="https://site.example/guides/calendly-alternative">'
  const link = doc.querySelector('link')!
  applySeo('/u/anita', doc)
  expect(doc.title).toBe('Book a time | Avasara')
  expect(titleFor('/b/123')).toBe('Your booking | Avasara')
  expect(link.hasAttribute('href')).toBe(false)
  applySeo('/privacy', doc)
  expect(link.getAttribute('href')).toBe('https://site.example/privacy')
})
