// Makes the small icons from the owner's logo (assets/brand/avasara-logo-source.png). Run by hand when the logo changes:
//   node scripts/make-icons.mjs [output folder]
// - Round, see-through outside the circle: browser tabs and search results, which often place icons in a white circle.
// - Full-bleed square ("maskable"): phones cut their own shape. https://web.dev/articles/maskable-icon
// Uses the installed Chrome through Playwright, so there is no image library to add.
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const out = process.argv[2] ?? 'apps/web/public'
const TILE = { at: 410, size: 1228 } // the maroon tile inside the 2048 px source
const source = `data:image/png;base64,${readFileSync('assets/brand/avasara-logo-source.png').toString('base64')}`

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
const draw = (size, shape) => page.evaluate(async ({ source, TILE, size, shape }) => {
  const img = new Image()
  img.src = source
  await img.decode()
  // Draw large, then halve step by step: small sizes stay crisp.
  let c = Object.assign(document.createElement('canvas'), { width: 1536, height: 1536 })
  const g = c.getContext('2d')
  g.imageSmoothingQuality = 'high'
  if (shape === 'round') { g.beginPath(); g.arc(768, 768, 766, 0, Math.PI * 2); g.clip() }
  const fill = g.createLinearGradient(0, 0, 0, 1536) // the tile's own colours, top to bottom
  fill.addColorStop(0, 'rgb(118,25,46)')
  fill.addColorStop(1, 'rgb(153,36,62)')
  g.fillStyle = fill
  g.fillRect(0, 0, 1536, 1536)
  // The tile, slightly enlarged past the edge, without its own rounded corners.
  const r = shape === 'round' ? 1 : 0.94
  const w = 1536 * r, at = (1536 - w) / 2
  g.save()
  g.beginPath()
  g.roundRect(at + 8, at + 8, w - 16, w - 16, w * 0.2)
  g.clip()
  g.drawImage(img, TILE.at, TILE.at, TILE.size, TILE.size, at, at, w, w)
  g.restore()
  while (c.width > size * 2) {
    const n = Object.assign(document.createElement('canvas'), { width: c.width / 2, height: c.height / 2 })
    const ng = n.getContext('2d')
    ng.imageSmoothingQuality = 'high'
    ng.drawImage(c, 0, 0, n.width, n.height)
    c = n
  }
  const end = Object.assign(document.createElement('canvas'), { width: size, height: size })
  const eg = end.getContext('2d')
  eg.imageSmoothingQuality = 'high'
  eg.drawImage(c, 0, 0, size, size)
  return end.toDataURL('image/png').split(',')[1]
}, { source, TILE, size, shape }).then((b64) => Buffer.from(b64, 'base64'))

// 32 and 48 keep their old names: Google asks for a favicon address that doesn't change.
// https://developers.google.com/search/docs/appearance/favicon-in-search
for (const size of [32, 48]) writeFileSync(`${out}/brand/avasara-logo-${size}.png`, await draw(size, 'round'))
for (const size of [96, 192, 512]) writeFileSync(`${out}/brand/avasara-round-${size}.png`, await draw(size, 'round'))
writeFileSync(`${out}/brand/avasara-maskable-512.png`, await draw(512, 'square'))

// favicon.ico holding PNGs. https://en.wikipedia.org/wiki/ICO_(file_format)
const sizes = [16, 32, 48]
const pngs = []
for (const s of sizes) pngs.push(await draw(s, 'round'))
const head = Buffer.alloc(6 + 16 * sizes.length)
head.writeUInt16LE(1, 2)
head.writeUInt16LE(sizes.length, 4)
let offset = head.length
sizes.forEach((s, i) => {
  const at = 6 + 16 * i
  head.writeUInt8(s, at)
  head.writeUInt8(s, at + 1)
  head.writeUInt16LE(1, at + 4)
  head.writeUInt16LE(32, at + 6)
  head.writeUInt32LE(pngs[i].length, at + 8)
  head.writeUInt32LE(offset, at + 12)
  offset += pngs[i].length
})
writeFileSync(`${out}/favicon.ico`, Buffer.concat([head, ...pngs]))
await browser.close()
