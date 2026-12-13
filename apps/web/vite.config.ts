/// <reference types="vitest/config" />
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages serves the site from /<repo>/ — https://vite.dev/guide/static-deploy#github-pages
  base: '/avasara/',
  plugins: [react(), tailwindcss()],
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
