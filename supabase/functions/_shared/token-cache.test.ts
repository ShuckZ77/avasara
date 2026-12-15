import { describe, expect, it } from 'vitest'
import { tokenCache } from './token-cache.ts'

describe('Google access token cache', () => {
  it('reuses a token until it is old, shares one request, and forgets dropped or failed ones', async () => {
    let t = 0, n = 0
    const c = tokenCache(() => t, 100, 2)
    const make = async () => `t${++n}`
    expect(await Promise.all([c.get('a', make), c.get('a', make)])).toEqual(['t1', 't1'])
    t = 101
    expect(await c.get('a', make)).toBe('t2')
    c.drop('a')
    expect(await c.get('a', make)).toBe('t3')
    await expect(c.get('b', async () => { throw new Error('revoked') })).rejects.toThrow('revoked')
    expect(await c.get('b', make)).toBe('t4')
    await c.get('c', make) // over the size limit: the oldest (a) goes
    expect(await c.get('a', make)).toBe('t6')
  })
})
