import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import { createServer, type Plugin } from 'vite'

/**
 * Real text for readers that don't run JavaScript (crawlers, link checkers, Google's OAuth brand review).
 * Google asks that the home page describes the app and links to the privacy policy:
 * https://support.google.com/cloud/answer/13464321
 *
 * It goes in <noscript>, not in #root: the host serves index.html for EVERY unknown path, so home text in #root
 * would flash on guests' booking pages. Clean-link builds only (with # links, /privacy isn't a real address).
 */
const HOME = `<main>
      <h1>Avasara</h1>
      <p>Avasara is a free, open-source booking link that lives in your own Google. Share one link, people pick a time you are free, and the meeting appears in your Google Calendar with a Google Meet link.</p>
      <h2>How Avasara uses Google data</h2>
      <ul>
        <li>Sign in with Google: your name, email address and profile photo, to create your account.</li>
        <li>Google Calendar, only if you connect it: checks when you are busy, so people only see free times, and adds, moves or cancels the meetings people book.</li>
        <li>Google Sheets, only if you turn it on: keeps a copy of your bookings in one sheet that Avasara creates in your Drive.</li>
      </ul>
      <p>This site needs JavaScript to book a time or sign in.</p>
      <p><a href="/privacy">Privacy Policy</a> · <a href="/terms">Terms of Use</a> · <a href="https://github.com/ShuckZ77/avasara">Source code</a></p>
    </main>`

/** The site header and footer need a browser (theme, sign-in state) and are not part of the text: render nothing. */
const noChrome: Plugin = {
  name: 'avasara-no-chrome',
  enforce: 'pre',
  resolveId: (id) => (/\/layout\/Site(Header|Footer)$/.test(id) ? '\0no-chrome' : undefined),
  load: (id) => (id === '\0no-chrome' ? 'export const SiteHeader = () => null; export const SiteFooter = () => null' : undefined),
}

const ROOT = '<div id="root"></div>'

export function staticText(alias: Record<string, string>): Plugin {
  let outDir = ''
  let root = ''
  let on = false
  return {
    name: 'avasara-static-text',
    apply: 'build',
    configResolved(config) {
      root = config.root
      outDir = path.resolve(config.root, config.build.outDir)
      on = config.env.VITE_ROUTER === 'path' && config.base === '/'
    },
    async closeBundle() {
      if (!on) return
      const index = path.join(outDir, 'index.html')
      const html = readFileSync(index, 'utf8')
      if (html.split(ROOT).length !== 2) throw new Error('static-text: index.html must contain the empty #root exactly once')
      const page = (text: string) => html.replace(ROOT, () => `${ROOT}\n    <noscript>${text}</noscript>`)

      // Render the app's own legal pages, so the text can never drift from what visitors read.
      // https://vite.dev/guide/ssr
      const server = await createServer({
        root, configFile: false, mode: 'production', appType: 'custom', logLevel: 'error',
        server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true },
        resolve: { alias }, plugins: [noChrome, react()],
      })
      try {
        const { legalHtml } = await server.ssrLoadModule('/src/pages/legal/static.tsx')
        for (const name of ['privacy', 'terms'] as const) writeFileSync(path.join(outDir, `${name}.html`), page(legalHtml(name)))
      } finally {
        await server.close()
      }
      writeFileSync(index, page(HOME))
    },
  }
}
