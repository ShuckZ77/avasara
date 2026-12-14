import { describe, expect, it } from 'vitest'
import { loadGoogleIdentity, makeNonce } from './google-identity'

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
