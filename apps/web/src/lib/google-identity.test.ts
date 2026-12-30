import { describe, expect, it } from 'vitest'
import { loadGoogleIdentity, makeNonce, scopesFor } from './google-identity'

describe('Google sign-in helpers', () => {
  it('nonce: Google gets the SHA-256 of the raw value (Supabase re-hashes the raw one to compare)', async () => {
    const { raw, hashed } = await makeNonce()
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))
    expect(hashed).toBe(Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join(''))
    expect(hashed).toMatch(/^[0-9a-f]{64}$/)
    expect((await makeNonce()).raw).not.toBe(raw) // fresh each time
  })
  it('a blocked Google script rejects, so the page can fall back to the redirect sign-in', async () => {
    const load = loadGoogleIdentity(50)
    document.head.querySelector('script[src*="accounts.google.com"]')?.dispatchEvent(new Event('error'))
    await expect(load).rejects.toThrow(/blocked|timed out/)
  })
})

// Phase 0.3: each connect asks for exactly the non-sensitive permissions of the features that will be on.
describe('Google permissions a connect asks for', () => {
  it('only what is on, never a sensitive permission', () => {
    const both = scopesFor({ calendar: true, sheet: true }).split(' ')
    expect(both).toEqual(['openid', 'email', 'https://www.googleapis.com/auth/calendar.freebusy', 'https://www.googleapis.com/auth/calendar.app.created', 'https://www.googleapis.com/auth/drive.file'])
    expect(scopesFor({ calendar: false, sheet: true })).toBe('openid email https://www.googleapis.com/auth/drive.file')
    expect(scopesFor({ calendar: true, sheet: false })).not.toContain('drive.file')
    for (const s of both) expect(s).not.toMatch(/events\.owned|gmail|calendar$|calendar\.events$/)
  })
})
