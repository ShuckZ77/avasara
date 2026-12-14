import { describe, expect, it } from 'vitest'
import { decrypt, encrypt, importKey } from './crypto.ts'

const keyB64 = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))

describe('token encryption (AES-GCM)', () => {
  it('round-trips, uses a fresh IV each time, and never stores the plain token', async () => {
    const key = await importKey(keyB64())
    const a = await encrypt(key, '1//refresh-token'), b = await encrypt(key, '1//refresh-token')
    expect(a).not.toBe(b)
    expect(a).not.toContain('refresh')
    expect(await decrypt(key, a)).toBe('1//refresh-token')
  })
  it('refuses tampered values and the wrong key; rejects short keys', async () => {
    const key = await importKey(keyB64())
    const v = await encrypt(key, 'secret')
    const bytes = Uint8Array.from(atob(v), (c) => c.charCodeAt(0)); bytes[bytes.length - 1] ^= 1
    await expect(decrypt(key, btoa(String.fromCharCode(...bytes)))).rejects.toThrow()
    await expect(decrypt(await importKey(keyB64()), v)).rejects.toThrow()
    await expect(importKey(btoa('too short'))).rejects.toThrow(/32 bytes/)
  })
})
