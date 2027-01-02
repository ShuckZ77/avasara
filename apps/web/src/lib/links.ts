import { appUrl, managePath } from './routing'

/** Public booking link for a handle (# links on GitHub Pages, clean links where the host supports them). */
export const linkFor = (handle: string) => appUrl(`/u/${handle}`)

/** The guest's private manage link. The token always sits after a '#': never sent to a server or in Referer. */
export const manageLinkFor = (id: string, token: string, base = '') => appUrl(managePath(base, id, token))
