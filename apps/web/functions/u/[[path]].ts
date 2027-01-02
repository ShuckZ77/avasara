// Cloudflare Pages Function for booking pages: WhatsApp and other previews get the host's name; people get the normal page
// at once. Free plan: 100,000 requests a day, then Cloudflare serves the plain page if the project is set to "Fail open".
// https://developers.cloudflare.com/pages/functions/pricing/ · https://developers.cloudflare.com/pages/functions/routing/
import { PREVIEW_BOT, slotsUrl, withPreview, type Card } from '../../src/lib/link-preview.ts'
import { SAFETY_HEADERS } from '../../src/lib/site-headers.ts'

interface Context { request: Request; next(): Promise<Response>; passThroughOnException?(): void }

async function cardFor(api: string, handle: string): Promise<Card | null> {
  const res = await fetch(api, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ action: 'card', handle }), signal: AbortSignal.timeout(2_500) })
  return res.ok ? ((await res.json()) as { card: Card | null }).card : null
}

export async function onRequest(ctx: Context): Promise<Response> {
  ctx.passThroughOnException?.()
  const page = await ctx.next()
  const headers = new Headers(page.headers)
  for (const [k, v] of Object.entries(SAFETY_HEADERS)) headers.set(k, v)
  headers.set('X-Robots-Tag', 'noindex')
  headers.set('X-Avasara-Page', 'function') // the release check looks for this: only this file sends it
  headers.set('Content-Security-Policy', "frame-ancestors 'none'") // the rest of the policy is the <meta> tag in the page
  const init = { status: page.status, statusText: page.statusText, headers }
  const { request } = ctx
  const html = page.status === 200 && (page.headers.get('Content-Type') ?? '').includes('text/html')
  if (!html || request.method !== 'GET' || !PREVIEW_BOT.test(request.headers.get('User-Agent') ?? '')) return new Response(page.body, init)
  const text = await page.text()
  const url = new URL(request.url)
  const handle = /^\/u\/([a-z0-9-]{3,30})\/?$/i.exec(url.pathname)?.[1].toLowerCase()
  const api = slotsUrl(text)
  const card = handle && api ? await cardFor(api, handle).catch(() => null) : null
  headers.delete('ETag') // the words are not the file's any more
  headers.delete('Content-Length')
  return new Response(withPreview(text, card, url.origin + url.pathname), init)
}
