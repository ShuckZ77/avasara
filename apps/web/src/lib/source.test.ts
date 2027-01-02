import { beforeEach, expect, it } from 'vitest'
import { currentSource, hostSource, tagged } from './source'

beforeEach(() => sessionStorage.clear())
const AT = 'https://site.example/'

it.each([
  ['https://www.google.co.in/', 'google'], ['https://www.google.com/search?q=secret', 'google'], ['https://www.bing.com/', 'bing'],
  ['https://chatgpt.com/', 'chatgpt'], ['https://www.perplexity.ai/', 'perplexity'], ['https://in.linkedin.com/', 'linkedin'], ['https://lnkd.in/x', 'linkedin'],
  ['https://m.youtube.com/', 'youtube'], ['https://github.com/ShuckZ77/avasara', 'github'],
  ['https://accounts.google.com/', undefined], ['https://shuckz77.github.io/avasara/', undefined], ['https://notgoogle.com/', undefined], ['https://private.example/team', undefined], ['', undefined], ['odd', undefined],
])('a new host who came from %s: %s', (from, word) => { expect(hostSource(AT, from)).toBe(word) })

it('the first answer stays for the visit: Google sign-in changes the referrer', () => {
  expect(hostSource(AT, 'https://github.com/')).toBe('github')
  expect(hostSource(`${AT}login`, 'https://www.google.com/')).toBe('github')
  sessionStorage.clear()
  expect(hostSource(AT, '')).toBeUndefined()
  expect(hostSource(AT, 'https://www.google.com/')).toBeUndefined()
})

it('a tag wins, also later, and never touches where a guest came from', () => {
  currentSource(`${AT}u/anita?src=whatsapp`)
  hostSource(AT, 'https://github.com/')
  expect(hostSource(`${AT}?src=booking_page`, '')).toBe('booking_page')
  expect(hostSource(`${AT}?src=${'x'.repeat(30)}`, '')).toBe('booking_page')
  expect(currentSource(AT)).toBe('whatsapp')
})

it('a tag is added with & when the link already has a question mark', () => {
  expect(tagged(`${AT}u/anita`, 'qr')).toBe(`${AT}u/anita?src=qr`)
  expect(tagged(`${AT}u/anita?meeting=demo`, 'maps')).toBe(`${AT}u/anita?meeting=demo&src=maps`)
})
