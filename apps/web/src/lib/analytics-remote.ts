// Sends product events to our own `track` function in small batches (cloud builds only). sendBeacon survives the page
// closing, adds no waiting, and as plain text needs no CORS preflight.
// https://developer.mozilla.org/docs/Web/API/Navigator/sendBeacon
import type { CloudConfig } from '@/data/config'
import type { Sink, TrackedEvent } from './analytics'
import { hasSessionHint } from './session-hint'

const MAX = 30

export function remoteSink(config: CloudConfig): Sink {
  const url = `${config.url}/functions/v1/track${config.region ? `?forceFunctionRegion=${config.region}` : ''}`
  let queue: (TrackedEvent & { handle?: string })[] = []
  const flush = () => {
    if (!queue.length) return
    const batch = queue
    queue = []
    const { session, width } = batch[0]
    try {
      navigator.sendBeacon(url, JSON.stringify({ session, width, events: batch.map(({ name, props, handle }) => ({ name, props, handle })) }))
    } catch { /* analytics must never break the app */ }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush() })
  window.addEventListener('pagehide', flush)
  return (e) => {
    if (navigator.webdriver) return
    const handle = /\/(?:u|embed)\/([a-z0-9-]{3,30})/i.exec(window.location.href)?.[1]?.toLowerCase()
    if (handle && hasSessionHint()) return // a host looking at booking pages isn't a guest
    queue.push({ ...e, handle })
    if (queue.length >= MAX) flush()
  }
}
