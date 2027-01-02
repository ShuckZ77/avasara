import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { usesOwnLink, wantsMeet } from './model.ts'
import { joinName, linkPlace } from './place.ts'

const LINKS: [string, string][] = [
  ['https://us02web.zoom.us/j/1', 'Zoom'], ['https://zoom.us/j/1', 'Zoom'], ['https://ZOOM.us/j/1', 'Zoom'],
  ['https://teams.live.com/meet/1', 'Microsoft Teams'], ['https://teams.microsoft.com/l/meetup-join/1', 'Microsoft Teams'],
  ['https://zoom.us.example.com', 'Online link'], ['https://notzoom.us/', 'Online link'], ['https://example.com/zoom.us', 'Online link'],
  ['https://teams.microsoft.com.evil.io', 'Online link'], ['https://meet.jit.si/x', 'Online link'], ['x', 'Online link'], ['', 'Online link'],
]
it.each(LINKS)('%s is called %s, and never gets a Google Meet link', (url, place) => {
  expect(linkPlace(url)).toBe(place)
  expect(usesOwnLink(place)).toBe(true)
  expect(wantsMeet(place)).toBe(false)
})

it('only an own link is an own link', () => {
  expect(['Google Meet', 'Phone call', 'WhatsApp call', 'In person'].map(usesOwnLink)).toEqual([false, false, false, false])
  expect(wantsMeet('Google Meet')).toBe(true)
})

it('"Join on" names the service, or the site when we do not know it', () => {
  expect(['https://us02web.zoom.us/j/1', 'https://www.example.com/room'].map(joinName)).toEqual(['Zoom', 'example.com'])
})

// Comparing with 'Online link' alone would treat "Zoom" as a Google Meet meeting. usesOwnLink() is the only right check.
it('no other file looks for "Online link" itself', () => {
  const root = join(import.meta.dirname, '../../../..')
  const files = ['apps/web/src', 'supabase/functions'].flatMap((d) => readdirSync(join(root, d), { recursive: true, encoding: 'utf8' }).map((f) => join(d, f)))
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && !/core[\\/](model|place)\.ts$/.test(f) && !f.includes('node_modules'))
  expect(files.length).toBeGreaterThan(100)
  expect(files.filter((f) => /ONLINE_LINK|'Online link'/.test(readFileSync(join(root, f), 'utf8')))).toEqual([])
})
