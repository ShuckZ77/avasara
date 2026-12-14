// End-to-end tests: a real browser clicks through the built site. https://playwright.dev/docs/test-configuration
import { defineConfig, devices } from '@playwright/test'

const PORT = 4173
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}/avasara/`,
    // Installed Google Chrome (present locally and on GitHub's ubuntu runners), so no browser download.
    channel: 'chrome',
    // Same zone locally and on CI (GitHub runners are UTC); the clock is pinned in e2e/fixtures.ts.
    timezoneId: 'Asia/Kolkata',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'], channel: 'chrome' } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
  ],
  // Test the production build, served the way GitHub Pages serves it (under /avasara/).
  webServer: {
    command: `pnpm build && pnpm --filter web preview --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}/avasara/`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    // Always local mode, even if apps/web/.env.local switches the app to Supabase: tests never touch real data.
    env: { VITE_DATA_STORE: 'local' },
  },
})
