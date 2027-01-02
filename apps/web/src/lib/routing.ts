// Two link styles from one codebase, chosen at build time:
//  - hash (default, GitHub Pages: no server rewrites):  https://shuckz77.github.io/avasara/#/u/anita
//  - path (VITE_ROUTER=path, Cloudflare: serves the app for any path): https://avasara.app/u/anita
// The guest's private manage token ALWAYS sits after a '#', so browsers never send it to any server or log.
export const PATH_ROUTES = import.meta.env.VITE_ROUTER === 'path'

/** Router basename for path mode: '/avasara' or '' (BrowserRouter wants no trailing slash). */
export const BASENAME = import.meta.env.BASE_URL.replace(/\/$/, '')

/** Full URL of an in-app path such as '/u/anita'. Pass origin '' for a same-site URL (history.replaceState). */
export function appUrl(path: string, origin = window.location.origin): string {
  return PATH_ROUTES ? `${origin}${BASENAME}${path}` : `${origin}${import.meta.env.BASE_URL}#${path}`
}

/** What a link told this page (React Router keeps it in history.state.usr) is said once, not again after a reload. */
export const forgetLinkState = () => window.history.replaceState({ ...window.history.state, usr: null }, '')

/** In-app path of a guest's manage page. Path mode: /b/<id>#<token>; hash mode: /b/<id>/<token> (all after the #). */
export const managePath = (base: string, id: string, token: string) =>
  PATH_ROUTES ? `${base}/b/${id}#${token}` : `${base}/b/${id}/${token}`

/** The guest's "Still coming?" page, in the same two styles. */
export const comingPath = (id: string, token: string) => (PATH_ROUTES ? `/c/${id}#${token}` : `/c/${id}/${token}`)
