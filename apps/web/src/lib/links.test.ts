import { describe, expect, it } from 'vitest'
import { shownLink } from './links'

describe('link shown in marketing copy', () => {
  it('temporary or developer addresses show a brand-style handle, not the temporary domain', () => {
    for (const host of ['bookavasara.pages.dev', 'abc123.bookavasara.pages.dev', 'shuckz77.github.io', 'localhost:5173', '127.0.0.1:4173']) {
      expect(shownLink('yourname', host)).toEqual({ prefix: 'avasara/', name: 'yourname' })
    }
  })
  it('our own domain shows the real address', () => {
    const r = shownLink('yourname', 'avasara.app')
    expect(r.name).toBe('yourname')
    expect(r.prefix.endsWith('/')).toBe(true)
  })
})
