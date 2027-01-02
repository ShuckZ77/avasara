/// <reference types="vitest/config" />
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { SAFETY_HEADERS } from './src/lib/site-headers.ts'
import { staticText } from './static-text.ts'

/**
 * Content-Security-Policy for production builds (GitHub Pages can't send headers, so a <meta> tag).
 * Allows only our own files plus the inline theme script, by its SHA-256 hash.
 * https://developer.mozilla.org/docs/Web/HTTP/Guides/CSP
 */
function csp(): Plugin {
  let api = ''
  let outDir = ''
  let pathRoutes = false
  let siteUrl = ''
  let policy = ''
  let gsi = false
  let turnstile = false
  return {
    name: 'avasara-csp',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir)
      pathRoutes = config.env.VITE_ROUTER === 'path'
      siteUrl = config.env.VITE_SITE_URL?.trim().replace(/\/+$/, '') ?? ''
      // Fail the BUILD if a secret key was configured: by the time the app could complain in the browser, the key
      // would already be public in the published JavaScript.
      const key = config.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? ''
      const jwtRole = () => { try { return JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role } catch { return '' } }
      if (key.startsWith('sb_secret_') || (key.startsWith('eyJ') && jwtRole() === 'service_role')) {
        throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY holds a SECRET key. Use the publishable key; rotate the secret one now.')
      }
      // Cloud builds may talk to their own Supabase project, and nothing else.
      const url = config.env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '') ?? ''
      // Google's sign-in button (cloud builds with a client ID): allow exactly what Google documents, nothing more.
      // https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid#content_security_policy
      gsi = config.env.VITE_DATA_STORE === 'supabase' && !!config.env.VITE_GOOGLE_CLIENT_ID?.trim()
      // The bot check on the booking form. Its secret key looks similar but is longer: never publish that one.
      // https://developers.cloudflare.com/turnstile/reference/content-security-policy/
      const siteKey = config.env.VITE_TURNSTILE_SITE_KEY?.trim() ?? ''
      if (siteKey.length > 30) throw new Error('VITE_TURNSTILE_SITE_KEY looks like the SECRET key. Use the site key; rotate the secret one now.')
      turnstile = config.env.VITE_DATA_STORE === 'supabase' && !!siteKey
      api = config.env.VITE_DATA_STORE === 'supabase' && /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) ? ` ${url}` : ''
    },
    transformIndexHtml(html) {
      const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
        (m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`,
      )
      policy = [
        "default-src 'self'",
        `script-src 'self' ${hashes.join(' ')}${gsi ? ' https://accounts.google.com/gsi/client' : ''}${turnstile ? ' https://challenges.cloudflare.com' : ''}`,
        `style-src 'self' 'unsafe-inline'${gsi ? ' https://accounts.google.com/gsi/style' : ''}`, // React style attributes (glider positions, flag)
        "img-src 'self' data:",
        "font-src 'self'",
        `connect-src 'self'${api}${gsi ? ' https://accounts.google.com/gsi/' : ''}`,
        `frame-src ${[gsi && 'https://accounts.google.com/gsi/', turnstile && 'https://challenges.cloudflare.com'].filter(Boolean).join(' ') || "'none'"}`,
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; ')
      // Link previews (WhatsApp, LinkedIn) need absolute URLs of THIS site.
      const withSite = siteUrl ? html.replaceAll('https://shuckz77.github.io/avasara', siteUrl) : html
      return withSite.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`)
    },
    // Hosts that send headers (Cloudflare Pages: _headers file) get the policy as a real header, plus what a
    // <meta> can't do: frame-ancestors (clickjacking). https://developers.cloudflare.com/pages/configuration/headers/
    closeBundle() {
      if (!pathRoutes || !policy) return
      writeFileSync(path.join(outDir, '_headers'), [
        '/*',
        `  Content-Security-Policy: ${policy}; frame-ancestors 'none'`,
        ...Object.entries(SAFETY_HEADERS).map(([k, v]) => `  ${k}: ${v}`),
        // The embed page is made for other websites (public/embed.js): drop the two headers that forbid framing. The
        // same policy still applies through the <meta> tag. Must come after the rule above.
        // https://developers.cloudflare.com/pages/configuration/headers/#detach-a-header
        '/embed/*',
        '  ! X-Frame-Options',
        '  ! Content-Security-Policy',
        '  X-Robots-Tag: noindex', // in the same block: a second '/embed/*' rule would replace this one
        // Personal and signed-in pages stay out of search results.
        // https://developers.google.com/search/docs/crawling-indexing/block-indexing
        // (/u/* is answered by functions/u/[[path]].ts, which sends its own; this line is for when that one is skipped.)
        ...['/u/*', '/b/*', '/c/*', '/demo/b/*', '/app', '/app/*', '/setup', '/attending', '/attending/*', '/login', '/stats'].flatMap((p) => [p, '  X-Robots-Tag: noindex']),
        '/sw.js', // a new version must reach every device: never kept
        '  Cache-Control: no-cache',
        '/assets/*',
        '  Cache-Control: public, max-age=31536000, immutable',
        '',
      ].join('\n'))
    },
  }
}

/**
 * Faster booking pages (clean-link cloud builds): on /u/<name> and /embed/<name>, index.html itself asks the server for the page and starts
 * downloading the page's code at once, instead of after the app has loaded. SupabaseStore.getPublicHost picks the answer up.
 * On /login it fetches the page's code and Google's button script side by side, instead of one after the other.
 * Must come before csp(), which allows inline scripts by their hash.
 */
function earlyPage(): Plugin {
  let url = ''
  let region = ''
  let google = false
  return {
    name: 'avasara-early-page',
    apply: 'build',
    configResolved({ env, base }) {
      const on = env.VITE_DATA_STORE === 'supabase' && env.VITE_ROUTER === 'path' && base === '/'
      url = on ? env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '') ?? '' : ''
      google = !!env.VITE_GOOGLE_CLIENT_ID?.trim()
      region = /^[a-z0-9-]+$/.test(env.VITE_SUPABASE_REGION?.trim() ?? '') ? `?forceFunctionRegion=${env.VITE_SUPABASE_REGION.trim()}` : ''
    },
    transformIndexHtml(html, { bundle }) {
      if (!url || !bundle) return html
      const chunks = Object.values(bundle).filter((c) => c.type === 'chunk')
      const booking = chunks.find((c) => c.facadeModuleId?.replaceAll('\\', '/').endsWith('/src/pages/BookingPage.tsx'))
      if (!booking) throw new Error('early-page: no BookingPage chunk')
      const login = chunks.find((c) => c.facadeModuleId?.replaceAll('\\', '/').endsWith('/src/pages/Login.tsx'))
      if (!login) throw new Error('early-page: no Login chunk')
      const withImports = (start: string) => {
        const files = new Set<string>()
        const add = (name: string) => {
          const c = chunks.find((x) => x.fileName === name)
          if (!c || c.isEntry || files.has(name)) return
          files.add(name)
          c.imports.forEach(add)
        }
        add(start)
        return [...files]
      }
      const script = `(function () {
        var ahead = function (files) { files.forEach(function (f) {
          var l = document.createElement("link"); l.rel = "modulepreload"; l.href = "/" + f; document.head.appendChild(l);
        }); };
        if (/^\\/login\\/?$/.test(location.pathname)) {
          ahead(${JSON.stringify(withImports(login.fileName))});
          ${google ? 'var g = document.createElement("link"); g.rel = "preload"; g.as = "script"; g.href = "https://accounts.google.com/gsi/client"; document.head.appendChild(g);' : ''}
          return;
        }
        var m = /^\\/(?:u|embed)\\/([a-z0-9-]{3,30})\\/?$/i.exec(location.pathname);
        if (!m || !window.fetch) return;
        var from = Date.now(), to = from + 8 * 864e5, handle = m[1].toLowerCase();
        // Give up after 10 seconds, so the app can ask again. Once the whole answer is in, it stays usable.
        var stop = window.AbortController ? new AbortController() : null;
        var timer = setTimeout(function () { if (stop) stop.abort(); }, 10000);
        var reply = fetch(${JSON.stringify(`${url}/functions/v1/slots${region}`)}, { method: "POST", headers: { "Content-Type": "text/plain" },
          body: JSON.stringify({ action: "page", handle: handle, from: new Date(from).toISOString(), to: new Date(to).toISOString() }), signal: stop ? stop.signal : undefined })
          .then(function (r) { return r.text().then(function (t) { clearTimeout(timer); return new Response(t, { status: r.status }); }); });
        reply.catch(function () {});
        window.__avasaraPage = { handle: handle, from: from, to: to, reply: reply };
        ahead(${JSON.stringify(withImports(booking.fileName))});
      })();`
      const at = '<meta name="description"'
      if (!html.includes(at)) throw new Error('early-page: index.html changed')
      return html.replace(at, () => `<script>${script}</script>\n    ${at}`)
    },
  }
}

/** '/avasara/' (GitHub Pages) or '/' etc. Refuses odd values (e.g. a Windows shell turning '/' into a disk path). */
function siteBase() {
  const b = process.env.VITE_BASE ?? '/avasara/'
  if (!/^\/([a-z0-9-]+\/)?$/.test(b)) throw new Error(`VITE_BASE must look like / or /name/ (got ${b})`)
  return b
}

const alias = {
  '@': path.resolve(import.meta.dirname, './src'),
  '@core': path.resolve(import.meta.dirname, '../../supabase/functions/_shared/core'),
}

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages serves the site from /avasara/; other hosts (Cloudflare) from / (VITE_BASE=/).
  base: siteBase(),
  plugins: [react(), tailwindcss(), earlyPage(), csp(), staticText(alias)],
  resolve: { alias },
  define: { __BUILD_YEAR__: new Date().getFullYear() },
  build: {
    rollupOptions: {
      output: {
        // The Supabase library gets its own named chunk (cloud mode only, loaded on first data use) so the
        // size check can budget it on its own. https://vite.dev/guide/build#chunking-strategy
        manualChunks: (id: string) => (id.includes('/node_modules/') && id.includes('@supabase') ? 'supabase' : undefined),
      },
    },
  },
  // 127.0.0.1 so both http://localhost:5173 and http://127.0.0.1:5173 work on Windows.
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  test: {
    environment: 'jsdom',
    // Always local mode, whatever apps/web/.env.local says: unit tests never touch the real database.
    env: { VITE_DATA_STORE: 'local' },
    // Web app tests + the shared booking core (supabase/functions/_shared/core).
    dir: '../..',
    include: ['apps/web/src/**/*.test.{ts,tsx}', 'supabase/functions/_shared/**/*.test.ts', 'supabase/migrations/**/*.test.ts'],
    setupFiles: [path.resolve(import.meta.dirname, './src/test/setup.ts')],
    css: true,
    testTimeout: 15_000, // a busy machine (first import of a page) is not a fault
  },
})
