// Counts a page that failed (docs/modules/analytics.md): the kind of page and the kind of failure. Never the error's words,
// the address or a stack: they can hold a guest's private token.
import { track } from './analytics'
import { PUBLIC_PAGES } from './seo'

const KNOWN = ['/login', '/app', '/setup', '/attending', '/stats', '/db', '/demo', ...Object.keys(PUBLIC_PAGES)]
/** Route pattern only: never the handle, the guest's secret token or anything a person typed. */
export const routePattern = (p: string) => (KNOWN.includes(p) ? p : p.startsWith('/u/') ? '/u/:handle' : p.startsWith('/embed/') ? '/embed/:handle' : p.startsWith('/b/') ? '/b/:id' : p.startsWith('/c/') ? '/c/:id' : p.startsWith('/attending/') ? '/attending/:id' : p.startsWith('/demo/b/') ? '/demo/b/:id' : p.startsWith('/app/bookings/') ? '/app/bookings/:id/move' : p.startsWith('/app/') ? p : '404')

export type FailCode = 'crash' | 'chunk' | 'AVA-9001' | 'AVA-9003'

/** "chunk": a file of the page could not be loaded. The words are looked at here, never sent. */
export const failCode = (error: unknown): FailCode =>
  (/dynamically imported module|importing a module script failed|unable to preload css/i.test(String((error as Error | null)?.message)) ? 'chunk' : 'crash')

let last = ''
/** At most once per page view, and not while offline. Never throws. */
export function pageFailed(pathname: string, code: FailCode): void {
  try {
    const view = `${window.location.href} ${(window.history.state as { key?: string } | null)?.key}` // the router's key: new for each page view
    if (!navigator.onLine || view === last) return
    last = view
    track('page_failed', { path: routePattern(pathname), code })
  } catch { /* counting must never break the error page */ }
}
