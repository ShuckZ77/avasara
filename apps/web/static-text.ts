import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import { createServer, type Plugin } from 'vite'

/** Used by the home text and llms.txt. When one of these goes live, also update the comparison table, the WhatsApp and
 *  tutors guides and README.md. */
const NOT_YET = 'team scheduling, automatic reminders, payments, webhooks, Outlook, and an MCP server for AI assistants'

/**
 * For search engines, AI crawlers, link previews and Google's OAuth brand review: real HTML for every public page,
 * plus robots.txt, sitemap.xml and llms.txt. Clean-link builds only (with # links, /privacy isn't a real address).
 *
 * Guides and legal pages get their own file with the full page in #static (the app replaces it: lib/static-page.ts).
 * The home text goes in <noscript> instead: the host serves index.html for EVERY unknown path, so visible home text
 * would flash on guests' booking pages.
 * When these words change, also change the date of '/' in src/lib/seo.ts (sitemap).
 * Google asks that the home page describes the app and links to the privacy policy:
 * https://support.google.com/cloud/answer/13464321
 */
const home = (guides: string) => `<main>
      <h1>Avasara: your booking link that lives in your own Google</h1>
      <p>Avasara is a free, open-source booking link for people who share their time one to one, such as tutors, consultants and small clinics. It is made in India.</p>
      <p>Share one link on WhatsApp. People pick a time you are free, and the meeting lands in your own Google Calendar, with a Google Meet link if you want one. Guests need no account.</p>
      <h2>What you can do with it</h2>
      <ul>
        <li>Share one link in messages, on your profile or in your email signature, or print its QR code.</li>
        <li>Meet on Google Meet, Zoom, Teams, by phone or WhatsApp call, or in person.</li>
        <li>Put the booking page on your own website with two lines of code, or use the API.</li>
        <li>Ask up to five questions of your own on the booking form.</li>
        <li>Keep private notes on bookings and a live copy in your own Google Sheet.</li>
      </ul>
      <h2>What it costs</h2>
      <p>Nothing. There is no paid plan. The code is open source under the MIT licence.</p>
      <h2>What it does not do yet</h2>
      <p>Not available yet: ${NOT_YET}.</p>
      <h2>How it compares</h2>
      <p>If one booking page is enough, Google Calendar has a free one. Teams will be better served by Calendly or Cal.com today. <a href="/guides/calendly-alternative">See the free plans side by side</a>.</p>
      <p>Avasara is Sanskrit for the right moment.</p>
      <h2>How Avasara uses Google data</h2>
      <ul>
        <li>Sign in with Google: your name, email address and profile photo, to create your account.</li>
        <li>Google Calendar, only if you connect it: checks when you are busy, so people only see free times, and adds, moves or cancels the meetings people book.</li>
        <li>Google Sheets, only if you turn it on: keeps a copy of your bookings in one sheet that Avasara creates in your Drive.</li>
      </ul>
      <h2>Guides</h2>
      <ul>${guides}</ul>
      <p>This site needs JavaScript to book a time, to save your answer or to sign in.</p>
      <p><a href="/status">Help and status</a> · <a href="/developers">Website embed and API</a> · <a href="/privacy">Privacy Policy</a> · <a href="/terms">Terms of Use</a> · <a href="${REPO}">Source code</a></p>
    </main>`

const ROOT = '<div id="root"></div>'
const REPO = 'https://github.com/ShuckZ77/avasara'
const DEFAULT_SITE = 'https://bookavasara.pages.dev'

interface PageInfo { title: string; description: string; updated: string }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
const short = (p: PageInfo) => p.title.replace(' | Avasara', '')

/** Replace one piece of index.html; fail the build if the page no longer has it. */
function swap(html: string, find: RegExp, put: string): string {
  if (!find.test(html)) throw new Error(`static-text: index.html has no ${find}`)
  return html.replace(find, () => put)
}

/** index.html with this page's own title, description, link preview and canonical address. */
function withHead(html: string, url: string, p: PageInfo): string {
  const title = esc(p.title)
  const description = esc(p.description)
  let h = swap(html, /<title>[^<]*<\/title>/, `<title>${title}</title>\n    <link rel="canonical" href="${url}" />`)
  h = swap(h, /<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${description}" />`)
  h = swap(h, /<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${title}" />`)
  h = swap(h, /<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${description}" />`)
  return swap(h, /<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${url}" />`)
}

/** Who and what this site is. Not a SoftwareApplication: Google requires real ratings for that type, and we have none.
 *  https://developers.google.com/search/docs/appearance/site-names (alternateName, with the bare address last, is what
 *  Google suggests when it shows another name than ours)
 *  https://developers.google.com/search/docs/appearance/structured-data/software-app */
const siteJson = (site: string, description: string) => JSON.stringify({
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Organization', '@id': `${site}/#org`, name: 'Avasara', url: `${site}/`, logo: `${site}/brand/avasara-logo-512.png`, sameAs: [REPO] },
    { '@type': 'WebSite', '@id': `${site}/#site`, name: 'Avasara', alternateName: ['Avasara Booking', new URL(site).hostname], url: `${site}/`, description, publisher: { '@id': `${site}/#org` } },
  ],
})

/** https://www.sitemaps.org/protocol.html */
const sitemap = (site: string, pages: [string, PageInfo][]) => [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...pages.map(([at, p]) => `  <url><loc>${site}${at}</loc><lastmod>${p.updated}</lastmod></url>`),
  '</urlset>', '',
].join('\n')

/** Everyone may crawl, AI assistants included. Private pages are kept out of results by a noindex header
 *  (vite.config.ts), not here: a crawler must be able to read that header.
 *  https://developers.google.com/search/docs/crawling-indexing/block-indexing */
const robots = (site: string) => `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`

/** A short summary for AI tools that look for one (https://llmstxt.org). Google Search ignores it. */
const llms = (site: string, description: string, guides: [string, PageInfo][]) => `# Avasara

> ${description}

Works with Google Calendar, Google Meet and Google Sheets. Meetings can also be on Zoom, Teams, by phone, WhatsApp call or in person. QR code, website embed and API included. Up to five own questions on the booking form. Guests need no account. MIT licensed.
Free, with no paid plan. Made for people who share their time one to one: tutors, coaches, consultants, small clinics.
Not available yet: ${NOT_YET}.

## Guides

${guides.map(([at, p]) => `- [${short(p)}](${site}${at}): ${p.description}`).join('\n')}

## For developers

- [Embed and API guide](${site}/developers): show a booking page on any website, or read free times and make bookings from a program
- [OpenAPI description](${site}/openapi.json)

## More

- [Demo booking page](${site}/demo)
- [Help and live status](${site}/status)
- [Privacy Policy](${site}/privacy)
- [Source code](${REPO})
`

/** Shown by Cloudflare (with a real 404) for a missing file in the same folder. Never at the top level: that would turn off
 *  the app for every booking link. https://developers.cloudflare.com/pages/configuration/serving-pages/ */
const missing = (html: string) => swap(swap(swap(html, /<title>[^<]*<\/title>/, '<title>Page not found | Avasara</title>\n    <meta name="robots" content="noindex" />'),
  /<script type="module"[^>]*><\/script>/, ''),
  /<div id="root"><\/div>/, '<main class="mx-auto max-w-md px-5 py-20"><h1 class="text-3xl">This page does not exist</h1><p class="mt-3 text-muted-foreground">Check the link, or go back to the start.</p><p class="mt-6"><a href="/">Go to the home page</a></p></main>')

/** The real header and footer need a browser (theme, sign-in state): use simple stand-ins of the same size. */
const staticChrome = (root: string): Plugin => ({
  name: 'avasara-static-chrome',
  enforce: 'pre',
  resolveId: (id) => (/\/layout\/Site(Header|Footer)(\.tsx)?$/.test(id) ? path.join(root, 'src/static/chrome.tsx').replaceAll('\\', '/') : undefined),
})

export function staticText(alias: Record<string, string>): Plugin {
  let outDir = ''
  let root = ''
  let site = DEFAULT_SITE
  let on = false
  return {
    name: 'avasara-static-text',
    apply: 'build',
    configResolved(config) {
      root = config.root
      outDir = path.resolve(config.root, config.build.outDir)
      site = config.env.VITE_SITE_URL?.trim().replace(/\/+$/, '') || DEFAULT_SITE
      on = config.env.VITE_ROUTER === 'path' && config.base === '/'
    },
    async closeBundle() {
      if (!on) return
      const html = readFileSync(path.join(outDir, 'index.html'), 'utf8')
      if (html.split(ROOT).length !== 2) throw new Error('static-text: index.html must contain the empty #root exactly once')
      const write = (name: string, text: string) => {
        const file = path.join(outDir, name)
        mkdirSync(path.dirname(file), { recursive: true })
        writeFileSync(file, text)
      }

      // Render the app's own pages, so the text can never drift from what visitors read. https://vite.dev/guide/ssr
      const server = await createServer({
        root, configFile: false, mode: 'production', appType: 'custom', logLevel: 'error',
        server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true },
        plugins: [staticChrome(root), react()], resolve: { alias },
      })
      try {
        const { pageHtml } = await server.ssrLoadModule('/src/static/render.tsx') as { pageHtml(path: string): string }
        const { PUBLIC_PAGES } = await server.ssrLoadModule('/src/lib/seo.ts') as { PUBLIC_PAGES: Record<string, PageInfo> }
        const pages = Object.entries(PUBLIC_PAGES)
        const guides = pages.filter(([at]) => at.startsWith('/guides/'))
        for (const [at, info] of pages.filter(([p]) => p !== '/')) {
          write(`${at.slice(1)}.html`, withHead(html, site + at, info).replace(ROOT, () => `<div id="static">${pageHtml(at)}</div>\n    ${ROOT}`))
        }
        const info = PUBLIC_PAGES['/']
        const links = guides.map(([at, p]) => `<li><a href="${at}">${esc(short(p))}</a></li>`).join('')
        write('index.html', withHead(html, `${site}/`, info)
          .replace('</head>', () => `  <script type="application/ld+json">${siteJson(site, info.description)}</script>\n  </head>`)
          .replace(ROOT, () => `${ROOT}\n    <noscript>${home(links)}</noscript>`))
        for (const folder of ['guides', 'assets']) write(`${folder}/404.html`, missing(html))
        write('sitemap.xml', sitemap(site, pages))
        write('robots.txt', robots(site))
        write('llms.txt', llms(site, info.description, guides))
      } finally {
        await server.close()
      }
    },
  }
}
