/** Public booking link for a handle (works on GitHub Pages under /avasara/ and on localhost). */
export const linkFor = (handle: string) => `${window.location.origin}${import.meta.env.BASE_URL}#/u/${handle}`
