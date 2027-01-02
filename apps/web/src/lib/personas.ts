// Demo cast: who the sample host and guest are on the demo page, the landing demo card and the landing scenes.
// A new pair on every page load (owner's request, 14 Dec 2026). Automated tests always get the first pair.
//
// ⚠️ DEMO ONLY. These are trademarked character names (Marvel: Disney; The Boys: Amazon/Sony). Swap them for original
//    names before any public launch or marketing; this file is the only place to change.
export interface Persona { name: string; short: string; headline: string }
export interface HostCard extends Persona { handle: string; meetingTitle: string }
export interface GuestCard extends Persona { email: string; notes: string }

// Mix and match (owner, 14 Dec): hosts and guests each come from BOTH universes, drawn independently.
const HOSTS: HostCard[] = [
  { name: 'Tony Stark', short: 'Tony', handle: 'tony', headline: 'Futurist · builds things in caves', meetingTitle: 'Genius office hours' },
  { name: 'Billy Butcher', short: 'Billy', handle: 'butcher', headline: 'Problem solver · diabolical results', meetingTitle: 'Proper planning session' },
  { name: 'Shuri', short: 'Shuri', handle: 'shuri', headline: 'Tech mentor · upgrades everything', meetingTitle: 'Tech mentoring sprint' },
  { name: 'Annie January', short: 'Annie', handle: 'starlight', headline: 'Brand coach · no cape required', meetingTitle: 'Rebrand clinic' },
  { name: 'Wanda Maximoff', short: 'Wanda', handle: 'wanda', headline: 'Mindfulness coach · rewrites sitcoms', meetingTitle: 'Reality check-in' },
  { name: 'Marvin Milk', short: 'Marvin', handle: 'mm', headline: 'Ops coach · colour-codes everything', meetingTitle: 'Checklist deep-dive' },
]
const GUESTS: GuestCard[] = [
  { name: 'Hughie Campbell', short: 'Hughie', headline: '', email: 'hughie@example.com', notes: 'First time booking anything heroic. I will bring snacks. Please no laser eyes.' },
  { name: 'Peter Parker', short: 'Peter', headline: '', email: 'peter@example.com', notes: 'Might be a few minutes late, something always comes up around 4.' },
  { name: 'Kimiko Miyashiro', short: 'Kimiko', headline: '', email: 'kimiko@example.com', notes: 'I will mostly listen. Very, very intensely.' },
  { name: 'Natasha Romanoff', short: 'Natasha', headline: '', email: 'natasha@example.com', notes: 'I already know your agenda. Let us skip to the good part.' },
  { name: 'Frenchie', short: 'Frenchie', headline: '', email: 'frenchie@example.com', notes: 'Can we talk chemistry? The useful kind, I promise.' },
  { name: 'Bruce Banner', short: 'Bruce', headline: '', email: 'bruce@example.com', notes: 'Please keep it calm. For everyone\'s sake.' },
]

/** Automated runs (unit tests, Playwright) get a fixed cast so results never depend on luck. */
export function automated(): boolean {
  try { return import.meta.env.MODE === 'test' || (typeof navigator !== 'undefined' && navigator.webdriver === true) } catch { return false }
}
const pick = <T,>(list: T[]) => (automated() ? list[0] : list[Math.floor(Math.random() * list.length)])

/** Chosen once per page load, independently: the demo's host and guest. */
export const DEMO_HOST: HostCard = pick(HOSTS)
export const DEMO_GUEST: GuestCard = pick(GUESTS)
export const initialsOf = (name: string) => name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()

/** Form placeholders, drawn independently again (so the forms don't just repeat the demo cast). Cheeky but work-safe:
 *  guest name and email show on real booking pages; guest notes only on the demo. Emails use example.com (reserved for examples). */
const hostPh = pick(HOSTS), guestPh = pick(GUESTS)
export const PLACEHOLDER = {
  guestName: guestPh.name, guestEmail: guestPh.email, guestNotes: guestPh.notes,
  hostName: hostPh.name, handle: hostPh.handle, meetingTitle: hostPh.meetingTitle, headline: hostPh.headline,
}
