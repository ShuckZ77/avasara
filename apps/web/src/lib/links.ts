import { appUrl, managePath } from './routing'

/** Public booking link for a handle (# links on GitHub Pages, clean links where the host supports them). */
export const linkFor = (handle: string) => appUrl(`/u/${handle}`)

/** The guest's private manage link. The token always sits after a '#': never sent to a server or in Referer. */
export const manageLinkFor = (id: string, token: string, base = '') => appUrl(managePath(base, id, token))

/** Temporary or developer addresses we don't present as the brand. */
const TEMPORARY_HOST = /(\.pages\.dev|\.github\.io|^localhost|^127\.0\.0\.1)(:\d+)?$/

/** How a booking link is SHOWN in marketing copy (hero, chat mockup). On our own domain: the real address.
 *  On a temporary address: a brand-style handle "avasara/name" (no temporary or unowned domain advertised).
 *  Never for copying or sharing: that is linkFor(). */
export function shownLink(name: string, host = window.location.host): { prefix: string; name: string } {
  if (TEMPORARY_HOST.test(host)) return { prefix: 'avasara/', name }
  const full = linkFor(name).replace(/^https?:\/\//, '')
  return { prefix: full.slice(0, full.length - name.length), name }
}
