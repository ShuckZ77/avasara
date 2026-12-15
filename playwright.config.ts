// End-to-end tests: a real browser clicks through the built site. https://playwright.dev/docs/test-configuration
import { defineConfig, devices } from '@playwright/test'

// Two link styles (apps/web/src/lib/routing.ts). Default run: # links under /avasara/ like GitHub Pages.
// E2E_ROUTER=path: clean links at / like Cloudflare, running only e2e/clean-links.spec.ts.
const CLEAN = process.env.E2E_ROUTER === 'path'
/** `pnpm tour`: iPhone (Safari's engine) + Android walk-through with pictures, instead of the normal tests. */
const TOUR = process.env.TOUR === '1'
const PORT = CLEAN ? 4174 : 4173
const SITE = CLEAN ? '/' : '/avasara/'
export default defineConfig({
  testDir: 'e2e',
  ...(TOUR ? { testMatch: 'phone-tour.spec.ts' } : CLEAN ? { testMatch: 'clean-links.spec.ts' } : { testIgnore: ['clean-links.spec.ts', 'phone-tour.spec.ts'] }),
  outputDir: 'test-results',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}${SITE}`,
    // Installed Google Chrome (present locally and on GitHub's ubuntu runners), so no browser download.
    ...(TOUR ? {} : { channel: 'chrome' }),
    // Same zone locally and on CI (GitHub runners are UTC); the clock is pinned in e2e/fixtures.ts.
    timezoneId: 'Asia/Kolkata',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: TOUR ? [
    { name: 'iphone', use: { ...devices['iPhone 13'] } },
    { name: 'android', use: { ...devices['Galaxy S9+'], channel: 'chrome', colorScheme: 'dark' } },
  ] : [
    { name: 'phone', use: { ...devices['Pixel 7'], channel: 'chrome' } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
  ],
  // Test the production build, served the way GitHub Pages serves it (under /avasara/).
  webServer: {
    command: `pnpm build && pnpm --filter web preview --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}${SITE}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    // Always local mode, even if apps/web/.env.local switches the app to Supabase: tests never touch real data.
    env: { VITE_DATA_STORE: 'local', ...(CLEAN ? { VITE_ROUTER: 'path', VITE_BASE: '/', MSYS_NO_PATHCONV: '1' } : {}) },
  },
})
