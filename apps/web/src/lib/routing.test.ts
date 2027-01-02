import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules() })

async function routing(router: string | undefined, base: string) {
  vi.stubEnv('VITE_ROUTER', router ?? '')
  vi.stubEnv('BASE_URL', base)
  vi.resetModules()
  return import('./routing')
}

describe('link styles', () => {
  it('# links under /avasara/ (GitHub Pages): token inside the route, all after the #', async () => {
    const r = await routing(undefined, '/avasara/')
    expect(r.appUrl('/u/anita', 'https://x.io')).toBe('https://x.io/avasara/#/u/anita')
    expect(r.appUrl(r.managePath('', 'id1', 'tok'), 'https://x.io')).toBe('https://x.io/avasara/#/b/id1/tok')
    expect(r.appUrl(r.comingPath('id1', 'tok'), 'https://x.io')).toBe('https://x.io/avasara/#/c/id1/tok')
    expect(r.appUrl('/login?signin=failed', '')).toBe('/avasara/#/login?signin=failed')
  })
  it('clean links at / (Cloudflare): the private token still sits after a #', async () => {
    const r = await routing('path', '/')
    expect(r.appUrl('/u/anita', 'https://avasara.app')).toBe('https://avasara.app/u/anita')
    expect(r.appUrl(r.managePath('/demo', 'id1', 'tok'), 'https://a.dev')).toBe('https://a.dev/demo/b/id1#tok')
    expect(r.appUrl(r.comingPath('id1', 'tok'), 'https://a.dev')).toBe('https://a.dev/c/id1#tok')
    expect(r.appUrl('/login', '')).toBe('/login')
    expect(r.BASENAME).toBe('')
  })
})
