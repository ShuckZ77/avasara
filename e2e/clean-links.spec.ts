// Clean links (no #), as served by Cloudflare. Run with: E2E_ROUTER=path pnpm e2e
import { expect, test } from './fixtures'

test('clean links: book, open the private link directly, cancel; the token never leaves the #', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto('u/priya')
  await page.getByRole('button', { name: /Intro call/ }).click()
  await page.getByRole('group', { name: /times$/ }).getByRole('button').first().click()
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.getByLabel('Name').fill('Rahul Verma')
  await page.getByLabel('Email').fill('rahul@example.com')
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByRole('heading', { name: "You're booked" })).toBeVisible()
  await page.getByRole('link', { name: 'Manage booking' }).click()
  await expect(page).toHaveURL(/\/b\/[0-9a-f-]{36}#[0-9a-f]{32}$/)
  const manageUrl = page.url()

  // Opening the private link fresh (as from an email or WhatsApp) works: the host serves the app for any path.
  await page.goto('about:blank')
  await page.goto(manageUrl)
  await expect(page.getByRole('heading', { name: 'Your booking' })).toBeVisible()
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  await expect(page.getByRole('heading', { name: 'Booking cancelled' })).toBeVisible()

  // A wrong token is refused; analytics keep only the route pattern.
  await page.goto(manageUrl.replace(/#[0-9a-f]{32}$/, '#' + '0'.repeat(32)))
  await expect(page.getByRole('heading', { name: 'Link not valid' })).toBeVisible()
  const events = await page.evaluate(() => localStorage.getItem('avasara-events') ?? '')
  expect(events).toContain('/b/:id')
  expect(events).not.toContain(manageUrl.split('#')[1])
  expect(errors).toEqual([])
})

test('clean links: deep links, the demo and unknown pages', async ({ page }) => {
  await page.goto('privacy')
  await expect(page.getByRole('heading', { name: 'Privacy Policy' })).toBeVisible()
  await page.goto('demo')
  await expect(page.getByRole('button', { name: /Intro call/ })).toBeVisible()
  await page.goto('')
  await page.getByRole('link', { name: 'See a booking page' }).first().click()
  await expect(page).toHaveURL(/\/demo$/)
  await page.goto('no/such/page')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})

test('clean links: home, privacy and terms have real text without JavaScript (crawlers, Google review)', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL })
  const page = await context.newPage()
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Avasara', level: 1 })).toBeVisible()
  await page.getByRole('link', { name: 'Privacy Policy' }).click()
  await expect(page.getByRole('heading', { name: 'Privacy Policy', level: 1 })).toBeVisible()
  await expect(page.getByText(/Limited Use requirements/)).toBeVisible()
  await page.getByRole('link', { name: 'Terms of Use' }).click()
  await expect(page.getByRole('heading', { name: 'Terms of Use', level: 1 })).toBeVisible()
  const robots = await page.request.get('/robots.txt')
  expect(await robots.text()).toContain('User-agent: *')
  await context.close()
})
