// Every browser test runs at the same moment in the same time zone, so results never depend on when or where
// they run (a real-clock test failed in the late afternoon once today's slots ran out; CI runs in UTC).
// https://playwright.dev/docs/clock · https://playwright.dev/docs/emulation#locale--timezone
import { test as base } from '@playwright/test'

/** Monday 4 January 2027, 9:00 AM in India (Asia/Kolkata, set in playwright.config.ts). */
export const NOW = new Date('2027-01-04T03:30:00Z')

export const test = base.extend({
  page: async ({ page }, use) => {
    await page.clock.setFixedTime(NOW)
    await use(page)
  },
})
export { expect, type Page } from '@playwright/test'
