/// <reference types="vitest/config" />
import { createHash } from 'node:crypto'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/**
 * Content-Security-Policy for production builds (GitHub Pages can't send headers, so a <meta> tag).
 * Allows only our own files plus the inline theme script, by its SHA-256 hash.
 * https://developer.mozilla.org/docs/Web/HTTP/Guides/CSP
 */
function csp(): Plugin {
  let api = ''
  return {
    name: 'avasara-csp',
    apply: 'build',
    configResolved(config) {
      // Fail the BUILD if a secret key was configured: by the time the app could complain in the browser, the key
      // would already be public in the published JavaScript.
      const key = config.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? ''
      const jwtRole = () => { try { return JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role } catch { return '' } }
      if (key.startsWith('sb_secret_') || (key.startsWith('eyJ') && jwtRole() === 'service_role')) {
        throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY holds a SECRET key. Use the publishable key; rotate the secret one now.')
      }
      // Cloud builds may talk to their own Supabase project, and nothing else.
      const url = config.env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '') ?? ''
      api = config.env.VITE_DATA_STORE === 'supabase' && /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) ? ` ${url}` : ''
    },
    transformIndexHtml(html) {
      const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
        (m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`,
      )
      const policy = [
        "default-src 'self'",
        `script-src 'self' ${hashes.join(' ')}`,
        "style-src 'self' 'unsafe-inline'", // React style attributes (glider positions, flag)
        "img-src 'self' data:",
        "font-src 'self'",
        `connect-src 'self'${api}`,
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; ')
      return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`)
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages serves the site from /<repo>/ — https://vite.dev/guide/static-deploy#github-pages
  base: '/avasara/',
  plugins: [react(), tailwindcss(), csp()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
      '@core': path.resolve(import.meta.dirname, '../../supabase/functions/_shared/core'),
    },
  },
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
    include: ['apps/web/src/**/*.test.{ts,tsx}', 'supabase/functions/_shared/core/**/*.test.ts', 'supabase/migrations/**/*.test.ts'],
    setupFiles: [path.resolve(import.meta.dirname, './src/test/setup.ts')],
    css: true,
  },
})
