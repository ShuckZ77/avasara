import { afterEach, describe, expect, it, vi } from 'vitest'
import { hasSessionHint } from './session-hint'

const store = (entries: Record<string, string>) => ({ getItem: (k: string) => entries[k] ?? null })
afterEach(() => vi.unstubAllEnvs())

describe('session hint (presentation only)', () => {
  it('local demo: the demo session key', () => {
    vi.stubEnv('VITE_DATA_STORE', 'local')
    expect(hasSessionHint(store({ 'avasara-session': 'id' }))).toBe(true)
    expect(hasSessionHint(store({}))).toBe(false)
  })
  it('cloud: only THIS project\'s Supabase session counts', () => {
    vi.stubEnv('VITE_DATA_STORE', 'supabase')
    vi.stubEnv('VITE_SUPABASE_URL', 'https://abcref.supabase.co')
    expect(hasSessionHint(store({ 'sb-abcref-auth-token': '{}' }))).toBe(true)
    expect(hasSessionHint(store({ 'sb-otherref-auth-token': '{}' }))).toBe(false)
    expect(hasSessionHint({ getItem: () => { throw new Error('blocked storage') } })).toBe(false)
  })
})
