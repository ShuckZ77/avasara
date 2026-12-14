/** Public booking link for a handle (works on GitHub Pages under /avasara/ and on localhost). */
export const linkFor = (handle: string) => `${window.location.origin}${import.meta.env.BASE_URL}#/u/${handle}`

/** The guest's private manage link. The token sits after '#', so it is never sent to a server or in Referer. */
export const manageLinkFor = (id: string, token: string, base = '') => `${window.location.origin}${import.meta.env.BASE_URL}#${base}/b/${id}/${token}`
