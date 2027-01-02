// A host's own meeting link, named after its service. Stored as event_types.meeting, so guests read "Zoom".
import { ONLINE_LINK } from './model.ts'
export const ZOOM = 'Zoom'
export const TEAMS = 'Microsoft Teams'

/** The exact host name or a real subdomain: "zoom.us.example.com" is not Zoom. */
export function linkPlace(url: string): string {
  try {
    const h = new URL(url).hostname
    if (h === 'zoom.us' || h.endsWith('.zoom.us')) return ZOOM
    if (h === 'teams.microsoft.com' || h === 'teams.live.com') return TEAMS
  } catch { /* not finished typing */ }
  return ONLINE_LINK
}

/** "Join on Zoom", or the site's name when we don't know the service. */
export function joinName(url: string): string {
  const place = linkPlace(url)
  return place === ONLINE_LINK ? new URL(url).hostname.replace(/^www\./, '') : place
}
