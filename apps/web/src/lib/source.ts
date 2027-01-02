// Where a guest came from: the `?src=` tag on a shared link (whatsapp, qr, bio, email, maps). Kept for this tab only.
import { SOURCE_PATTERN } from '@core/events.ts'

const KEY = 'avasara-src'

export function currentSource(href = window.location.href): string | undefined {
  const tag = /[?&]src=([^&#]*)/.exec(href)?.[1]?.toLowerCase()
  try {
    if (tag && SOURCE_PATTERN.test(tag)) sessionStorage.setItem(KEY, tag)
    return sessionStorage.getItem(KEY) ?? undefined
  } catch {
    return tag && SOURCE_PATTERN.test(tag) ? tag : undefined
  }
}

const HOST_KEY = 'avasara-host-src'
const SITES: [string, RegExp][] = [
  ['google', /^(www\.)?google\.[a-z]{2,3}(\.[a-z]{2})?$/], ['bing', /^(www\.)?bing\.com$/], ['chatgpt', /^(chatgpt\.com|chat\.openai\.com)$/],
  ['perplexity', /^(www\.)?perplexity\.ai$/], ['linkedin', /^(([a-z]+\.)?linkedin\.com|lnkd\.in)$/], ['youtube', /^(([a-z]+\.)?youtube\.com|youtu\.be)$/], ['github', /^github\.com$/],
]
function siteWord(referrer: string): string {
  try {
    const { hostname } = new URL(referrer)
    return SITES.find(([, is]) => is.test(hostname))?.[0] ?? ''
  } catch { return '' }
}

/** Where a new host came from: the tag on the link, else one word for a well-known site, never the address itself. Asked
 *  first when the app starts, because signing in with Google changes the referrer. Kept for this tab only. */
export function hostSource(href = window.location.href, referrer = document.referrer): string | undefined {
  const tag = /[?&]src=([^&#]*)/.exec(href)?.[1]?.toLowerCase()
  const good = tag && SOURCE_PATTERN.test(tag) ? tag : ''
  try {
    if (good || sessionStorage.getItem(HOST_KEY) === null) sessionStorage.setItem(HOST_KEY, good || siteWord(referrer))
    return sessionStorage.getItem(HOST_KEY) || undefined
  } catch {
    return good || undefined
  }
}

/** The same link, tagged, so Insights can show which place works. */
export const tagged = (url: string, src: 'whatsapp' | 'qr' | 'bio' | 'email' | 'maps') => `${url}${url.includes('?') ? '&' : '?'}src=${src}`
