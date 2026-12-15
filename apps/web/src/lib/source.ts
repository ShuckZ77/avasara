// Where a guest came from: the `?src=` tag on a shared link (whatsapp, qr, bio, email). Kept for this tab only.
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

/** The same link, tagged, so Insights can show which place works. */
export const tagged = (url: string, src: 'whatsapp' | 'qr' | 'bio' | 'email') => `${url}?src=${src}`
