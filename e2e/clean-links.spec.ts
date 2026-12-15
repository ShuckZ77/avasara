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
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel booking' }).click()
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
  const text = async (p: string) => (await page.request.get(p)).text()
  expect(await text('/robots.txt')).toMatch(/^User-agent: \*\nAllow: \/\n\nSitemap: https:\/\/.+\/sitemap\.xml/)
  expect(await text('/llms.txt')).toMatch(/^# Avasara/)
  // Every address in the sitemap is a real page with its own title and its own canonical address.
  const urls = [...(await text('/sitemap.xml')).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
  expect(urls).toHaveLength(7)
  const titles = new Set<string>()
  for (const url of urls) {
    await page.goto(new URL(url).pathname)
    titles.add(await page.title())
    expect(await page.locator('link[rel=canonical]').getAttribute('href')).toBe(url)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  }
  expect(titles.size).toBe(7)
  await context.close()
})

test('clean links: the app takes over a ready-made page without leaving a second copy', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto('guides/calendly-alternative')
  await expect(page.locator('#root h1')).toBeVisible()
  await expect(page.locator('#static')).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
  await page.getByRole('navigation', { name: 'More guides' }).getByRole('link', { name: 'For tutors and coaches' }).click()
  await expect(page).toHaveTitle(/tutors and coaches/)
  expect(errors).toEqual([])
})
