// Demo cast: who the sample host and guest are on the demo page, the landing demo card and the chat mockup.
// A new pair on every page load (owner's request, 14 Dec 2026). Automated tests always get the first pair.
//
// ⚠️ DEMO ONLY. These are trademarked character names (Marvel: Disney; The Boys: Amazon/Sony). Swap them for original
//    names before any public launch or marketing; this file is the only place to change.
export interface Persona { name: string; short: string; headline: string }

const HOSTS: Persona[] = [
  { name: 'Tony Stark', short: 'Tony', headline: 'Futurist · Mentor' },
  { name: 'Peter Parker', short: 'Peter', headline: 'Photography coach' },
  { name: 'Wanda Maximoff', short: 'Wanda', headline: 'Mindfulness coach' },
  { name: 'Natasha Romanoff', short: 'Natasha', headline: 'Career strategist' },
  { name: 'Steve Rogers', short: 'Steve', headline: 'Fitness coach' },
  { name: 'Shuri', short: 'Shuri', headline: 'Tech mentor' },
]
const GUESTS: Persona[] = [
  { name: 'Hughie Campbell', short: 'Hughie', headline: '' },
  { name: 'Annie January', short: 'Annie', headline: '' },
  { name: 'Billy Butcher', short: 'Billy', headline: '' },
  { name: 'Kimiko Miyashiro', short: 'Kimiko', headline: '' },
  { name: 'Marvin Milk', short: 'Marvin', headline: '' },
  { name: 'Frenchie', short: 'Frenchie', headline: '' },
]

/** Automated runs (unit tests, Playwright) get a fixed cast so results never depend on luck. */
function automated(): boolean {
  try { return import.meta.env.MODE === 'test' || (typeof navigator !== 'undefined' && navigator.webdriver === true) } catch { return false }
}
const pick = <T,>(list: T[]) => (automated() ? list[0] : list[Math.floor(Math.random() * list.length)])

/** Chosen once per page load. */
export const DEMO_HOST: Persona = pick(HOSTS)
export const DEMO_GUEST: Persona = pick(GUESTS)
export const initialsOf = (name: string) => name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()
