// Fun copy, one place to edit (owner's request, 14 Dec 2026). Shown on the landing page, the demo, the host's own
// dashboard and 404, never on a real host's booking page (guests there are on business).
// ⚠️ Mentions trademarked characters (Marvel, The Boys): swap before public launch, together with lib/personas.ts.
import { useEffect, useState } from 'react'
import { automated } from './personas'

export const LOADING_LINES = [
  'Polishing the Time Stone…', 'Asking J.A.R.V.I.S. nicely…', 'Butcher is double-checking the plan…',
  'Herding superheroes into one calendar…', 'Kimiko is on it. Silently.', 'Shuri is upgrading the loading bar…',
]
// The sign-in button while Google gets ready, and while it signs you in.
export const GOOGLE_WAIT = ['Knocking on Google’s door…', 'Straightening the doormat…', 'Good manners take time…']
export const SIGNING_IN = ['Signing you in…', 'Warming up your calendar…', 'Almost the right moment…']
// Shown AFTER the plain fact ("No upcoming bookings."), so they never restate it.
export const EMPTY_UPCOMING = [
  'Even Tony needed a first client.', 'Share your link on WhatsApp and watch it fill up.',
  'Butcher says: patience, mate.', 'An empty calendar is just a blank comic. Share your link.',
]
export const EMPTY_PAST = ['No past meetings yet. Your origin story starts with the first one.', 'History is empty. For now.']
export const EMPTY_CANCELLED = ['No cancellations. Everyone showed up. Heroic.', 'Nobody bailed. Not even Peter.']
export const BOOKED_LINES = ['Assembled. See you there.', 'Locked in. No time travel needed.', 'Booked faster than a speedster.', 'Done. Not even Wanda could rewrite this one.']
export const NOT_FOUND_LINES = ['This page took the wrong portal.', 'Even Natasha could not find this page.', 'This page went off to save the world. Try the home page.']

/** One line, chosen once per mount (stable while the screen is open). */
export function useFunLine(lines: string[]): string {
  const [line] = useState(() => lines[automated() ? 0 : Math.floor(Math.random() * lines.length)])
  return line
}

/** A line that changes every `ms` (loading screens). */
export function useRotatingLine(lines: string[], ms = 2000): string {
  const [i, setI] = useState(() => (automated() ? 0 : Math.floor(Math.random() * lines.length)))
  useEffect(() => {
    const t = window.setInterval(() => setI((n) => (n + 1) % lines.length), ms)
    return () => window.clearInterval(t)
  }, [lines.length, ms])
  return lines[i]
}

/** Real guest pages (a host's booking link or a guest's private link) stay strictly professional. */
export const onGuestPage = () => /\/(u|b|embed)\//.test(window.location.pathname + window.location.hash)
