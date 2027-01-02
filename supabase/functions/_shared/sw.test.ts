// The service worker as the browser runs it: apps/web/public/sw.js in a small stand-in for its world.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { expect, it } from 'vitest'

const code = readFileSync(join(import.meta.dirname, '../../../apps/web/public/sw.js'), 'utf8')
function start() {
  const on: Record<string, (e: object) => void> = {}, shown: [string, Record<string, unknown>][] = [], opened: string[] = []
  runInNewContext(code, { URL, self: {
    addEventListener: (name: string, f: (e: object) => void) => { on[name] = f }, skipWaiting() {}, location: { origin: 'https://site.dev' },
    registration: { showNotification: async (t: string, o: Record<string, unknown>) => { shown.push([t, o]) } }, clients: { openWindow: async (u: string) => { opened.push(u) } },
  } })
  const tap = (url: string) => on.notificationclick({ notification: { close() {}, data: { url } }, waitUntil() {} })
  return { on, shown, opened, tap }
}

it('never touches a page or file: there is no fetch handler', () => {
  expect(Object.keys(start().on).sort()).toEqual(['install', 'notificationclick', 'push'])
})
it('shows the alert, and a second change to one booking makes a sound again', () => {
  const s = start()
  s.on.push({ data: { json: () => ({ title: 'New booking', body: 'Rahul Verma', url: '/app/bookings?b=b1', tag: 'b1' }) }, waitUntil() {} })
  expect(s.shown[0]).toMatchObject(['New booking', { body: 'Rahul Verma', tag: 'b1', renotify: true, data: { url: '/app/bookings?b=b1' } }])
})
it('a message it can\'t read still shows something, without the sound flag that needs a tag', () => {
  const s = start()
  s.on.push({ data: null, waitUntil() {} })
  expect(s.shown[0]).toMatchObject(['Avasara', { renotify: false, data: { url: '/app/bookings' } }])
})
it('a tap opens a window on our own site only', () => {
  const s = start()
  s.tap('/app/bookings?b=b1'); s.tap('https://evil.example/')
  expect(s.opened).toEqual(['https://site.dev/app/bookings?b=b1'])
})
