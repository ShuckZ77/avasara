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
  return {
    name: 'avasara-csp',
    apply: 'build',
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
        "connect-src 'self'", // add the Supabase URL with Day 2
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
  // 127.0.0.1 so both http://localhost:5173 and http://127.0.0.1:5173 work on Windows.
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  test: {
    environment: 'jsdom',
    // Web app tests + the shared booking core (supabase/functions/_shared/core).
    dir: '../..',
    include: ['apps/web/src/**/*.test.{ts,tsx}', 'supabase/functions/_shared/core/**/*.test.ts', 'supabase/migrations/**/*.test.ts'],
    setupFiles: [path.resolve(import.meta.dirname, './src/test/setup.ts')],
    css: true,
  },
})
