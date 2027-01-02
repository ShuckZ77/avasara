// @vitest-environment node
// Link previews of booking pages: the words, and the Cloudflare function that puts them in, run with a fake Cloudflare.
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequest } from '../../functions/u/[[path]].ts'
import { PREVIEW_BOT, previewText, slotsUrl, withPreview, type Card } from './link-preview.ts'

const SLOTS = 'https://testref.supabase.co/functions/v1/slots?forceFunctionRegion=ap-northeast-1'
const html = readFileSync(`${import.meta.dirname}/../../index.html`, 'utf8').replace('<meta name="description"', `<script>fetch("${SLOTS}", {})</script>\n<meta name="description"`)
const demo = { title: 'Demo class', minutes: 30, place: 'Google Meet' }
const card = (o: Partial<Card> = {}): Card => ({ name: 'Anita Rao', headline: null, meetings: [demo], ...o })
const tag = (page: string, key: string) => new RegExp(`(?:property|name)="${key}" content="([^"]*)"`).exec(page)?.[1]
const PHONE = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'

describe('the words', () => {
  it('one meeting: its name, length and place. Several: the headline, or a general line. Nobody: no name', () => {
    expect(previewText(card())).toEqual({ title: 'Book a time with Anita Rao', text: 'Demo class, 30 min, Google Meet. Pick a time that suits you.' })
    expect(previewText(card({ meetings: [demo, demo], headline: 'Maths tutor' })).text).toBe('Maths tutor')
    expect(previewText(card({ meetings: [demo, demo] })).text).toBe('Pick a meeting and a time that suits you.')
    expect(previewText(card({ meetings: [] })).text).toBe('Pick a meeting and a time that suits you.')
    expect(previewText(null)).toEqual({ title: 'Book a time', text: 'Made with Avasara' })
  })
  it('what people type stays text, whatever it is', () => {
    const page = withPreview(html, card({ name: 'A"><script>alert(1)</script></title> $& \u202E\u200F' }), 'https://x.example/u/a')
    expect(page.match(/<script/g)).toHaveLength(html.match(/<script/g)!.length)
    expect(page.match(/<\/title>/g)).toHaveLength(1)
    expect(tag(page, 'og:title')).toBe('Book a time with A&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;&lt;/title&gt; $&amp;')
    expect(page.split('<body')[1]).toBe(html.split('<body')[1])
  })
  it('long and odd names', () => {
    const long = 'Ab '.repeat(40)
    expect([...previewText(card({ name: long })).title].length).toBeLessThanOrEqual('Book a time with '.length + 80)
    expect(previewText(card({ name: '😀'.repeat(90) })).title.endsWith('😀…')).toBe(true) // no half emoji
  })
  it('only preview programs are matched, never a phone', () => {
    for (const ua of ['WhatsApp/2.24.1 A', 'facebookexternalhit/1.1', 'LinkedInBot/1.0', 'Slackbot-LinkExpanding 1.0', 'TelegramBot (like TwitterBot)']) expect(PREVIEW_BOT.test(ua), ua).toBe(true)
    for (const ua of [PHONE, `${PHONE} [FBAN/EMA;FBAV/400]`, 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1']) expect(PREVIEW_BOT.test(ua), ua).toBe(false)
  })
  it('finds the server in the page; none in a build without one', () => {
    expect(slotsUrl(html)).toBe(SLOTS)
    expect(slotsUrl('<html></html>')).toBeNull()
  })
})

describe('functions/u/[[path]].ts', () => {
  const ask = vi.fn<typeof fetch>()
  const answer = (c: Card | null) => new Response(JSON.stringify({ card: c }))
  const open = (ua: string, o: { url?: string; method?: string; status?: number } = {}) => onRequest({
    request: new Request(o.url ?? 'https://bookavasara.pages.dev/u/Anita?src=whatsapp', { method: o.method ?? 'GET', headers: { 'User-Agent': ua } }),
    next: async () => new Response(o.status === 304 ? null : html, { status: o.status ?? 200, headers: { 'Content-Type': 'text/html; charset=utf-8', ETag: '"x"' } }),
  })
  beforeEach(() => { vi.stubGlobal('fetch', ask.mockReset().mockImplementation(async () => answer(card()))) })
  afterEach(() => vi.unstubAllGlobals())

  it('people: the page as it is, at once, with every safety header and no lookup', async () => {
    const r = await open(PHONE)
    expect(await r.text()).toBe(html)
    expect(ask).not.toHaveBeenCalled()
    for (const [k, v] of [['x-robots-tag', 'noindex'], ['x-avasara-page', 'function'], ['x-frame-options', 'DENY'], ['content-security-policy', "frame-ancestors 'none'"], ['x-content-type-options', 'nosniff'], ['etag', '"x"']]) expect(r.headers.get(k), k).toBe(v)
  })
  it('WhatsApp: the host\'s name, the round logo and this page\'s own address', async () => {
    const r = await open('WhatsApp/2.24')
    const page = await r.text()
    expect([ask.mock.calls[0][0], JSON.parse(String(ask.mock.calls[0][1]!.body))]).toEqual([SLOTS, { action: 'card', handle: 'anita' }])
    expect(page).toContain('<title>Book a time with Anita Rao | Avasara</title>')
    expect([tag(page, 'og:title'), tag(page, 'og:url'), tag(page, 'og:image'), tag(page, 'twitter:card')]).toEqual(['Book a time with Anita Rao', 'https://bookavasara.pages.dev/u/Anita', 'https://bookavasara.pages.dev/brand/avasara-round-512.png', 'summary'])
    expect(page).toContain('id="root"')
    expect([r.headers.get('etag'), r.headers.get('x-robots-tag')]).toEqual([null, 'noindex'])
  })
  it.each([
    ['no such host', async () => answer(null)],
    ['server error', async () => new Response('{}', { status: 500 })],
    ['odd answer', async () => new Response('<')],
    ['no connection', async () => { throw new Error('down') }],
  ])('%s: still the page, with a general title', async (_name, reply) => {
    ask.mockImplementation(reply)
    const r = await open('WhatsApp/2.24')
    expect(r.status).toBe(200)
    expect(await r.text()).toContain('<title>Book a time | Avasara</title>')
  })
  it('a trailing slash is the same page; a longer address is nobody\'s; 304 and HEAD pass through', async () => {
    await open('WhatsApp/2', { url: 'https://bookavasara.pages.dev/u/Anita/' })
    expect(ask).toHaveBeenCalledTimes(1)
    await open('WhatsApp/2', { url: 'https://bookavasara.pages.dev/u/a/b' })
    expect((await open('WhatsApp/2', { status: 304 })).status).toBe(304)
    await open('WhatsApp/2', { method: 'HEAD' })
    expect(ask).toHaveBeenCalledTimes(1)
  })
})
