// @vitest-environment node
// The script vite.config.ts writes into index.html for booking links: run for real here, with a fake page around it.
import { createHash } from 'node:crypto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import config from '../../vite.config'

interface Hooks { name: string; configResolved(c: object): void; transformIndexHtml(html: string, ctx: object): string }
const plugin = (name: string) => (config.plugins as unknown[]).flat().find((p) => (p as Hooks | null)?.name === name) as Hooks
const env = { VITE_DATA_STORE: 'supabase', VITE_ROUTER: 'path', VITE_SUPABASE_URL: 'https://testref.supabase.co' }
const chunk = (page: string) => ({ type: 'chunk', facadeModuleId: `/x/src/pages/${page}.tsx`, fileName: `assets/${page}.js`, imports: [] })

function build() {
  const resolved = { env, base: '/', root: '/x', build: { outDir: 'dist' } }
  let html = '<meta charset="UTF-8" /><meta name="description" content="x" />'
  for (const p of [plugin('avasara-early-page'), plugin('avasara-csp')]) {
    p.configResolved(resolved)
    html = p.transformIndexHtml(html, { bundle: { a: chunk('BookingPage'), b: chunk('Login') } })
  }
  return { html, script: /<script>([\s\S]*?)<\/script>/.exec(html)![1] }
}
type Page = { __avasaraPage: { reply: Promise<Response> } }
function open(fetch: typeof globalThis.fetch) {
  const window = { fetch, AbortController } as unknown as Page
  const document = { createElement: () => ({}), head: { appendChild: () => {} } }
  new Function('window', 'document', 'location', 'fetch', build().script)(window, document, { pathname: '/u/anita' }, fetch)
  return window.__avasaraPage.reply
}

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

it('the security policy carries the fingerprint of exactly this script', () => {
  const { html, script } = build()
  expect(html).toContain(`'sha256-${createHash('sha256').update(script).digest('base64')}'`)
})

it('gives up after 10 seconds, also when only the start of the answer arrived', async () => {
  const stuck = (signal: AbortSignal) => new Promise<never>((_, no) => signal.addEventListener('abort', () => no(signal.reason)))
  for (const fetch of [
    (_: unknown, o?: RequestInit) => stuck(o!.signal!),
    async (_: unknown, o?: RequestInit) => ({ status: 200, text: () => stuck(o!.signal!) }) as unknown as Response,
  ]) {
    const ended = open(fetch).then(() => 'answer', () => 'gave up')
    await vi.advanceTimersByTimeAsync(9_900)
    expect(await Promise.race([ended, 'waiting'])).toBe('waiting')
    await vi.advanceTimersByTimeAsync(200)
    expect(await ended).toBe('gave up')
  }
})

it('an answer that arrived in time stays usable, however late the app starts', async () => {
  const reply = open(async () => new Response('{"ok":1}', { status: 404 }))
  await vi.advanceTimersByTimeAsync(60_000)
  expect((await reply).status).toBe(404)
  expect(await (await reply).json()).toEqual({ ok: 1 })
})
