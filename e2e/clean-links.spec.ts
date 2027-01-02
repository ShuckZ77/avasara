// Clean links (no #), as served by Cloudflare. Run with: E2E_ROUTER=path pnpm e2e
import { createServer } from 'node:http'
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

test('clean links: the status page opens and a missing guide is not the home page', async ({ page }) => {
  await page.goto('status')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByRole('link', { name: /@/ }).first()).toHaveAttribute('href', /^mailto:/)
  // Cloudflare sends this file, with status 404, for anything missing under /guides.
  expect(await (await page.request.get('/guides/404.html')).text()).toContain('noindex')
})

test('clean links: home, privacy and terms have real text without JavaScript (crawlers, Google review)', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL })
  const page = await context.newPage()
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Avasara', level: 1 })).toBeVisible()
  const home = await page.locator('main').innerText()
  // Word for word what Google's brand review read: changing it means a new review (apps/web/static-text.ts).
  expect(home.replace(/\s+/g, ' ')).toContain('How Avasara uses Google data Sign in with Google: your name, email address and profile photo, to create your account. Google Calendar, only if you connect it: checks when you are busy, so people only see free times, and adds, moves or cancels the meetings people book. Google Sheets, only if you turn it on: keeps a copy of your bookings in one sheet that Avasara creates in your Drive.')
  for (const h of ['What it costs', 'What it does not do yet', 'How it compares']) await expect(page.getByRole('heading', { name: h })).toBeVisible()
  await expect(page.locator('main a[href="/developers"]')).toBeVisible()
  await page.getByRole('link', { name: 'Privacy Policy' }).click()
  await expect(page.getByRole('heading', { name: 'Privacy Policy', level: 1 })).toBeVisible()
  await expect(page.getByText(/Limited Use requirements/)).toBeVisible()
  await page.getByRole('link', { name: 'Terms of Use' }).click()
  await expect(page.getByRole('heading', { name: 'Terms of Use', level: 1 })).toBeVisible()
  const text = async (p: string) => (await page.request.get(p)).text()
  expect(await text('/robots.txt')).toMatch(/^User-agent: \*\nAllow: \/\n\nSitemap: https:\/\/.+\/sitemap\.xml/)
  expect(await text('/llms.txt')).toMatch(/^# Avasara/)
  expect((await page.request.get('/favicon.ico')).headers()['content-type']).toContain('icon') // it once answered with a web page
  for (const { src } of JSON.parse(await text('/site.webmanifest')).icons) expect((await page.request.get(`/${src}`)).headers()['content-type'], src).toBe('image/png')
  // Every address in the sitemap is a real page with its own title and its own canonical address.
  const urls = [...(await text('/sitemap.xml')).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
  expect(urls).toHaveLength(11)
  const titles = new Set<string>()
  for (const url of urls) {
    await page.goto(new URL(url).pathname)
    titles.add(await page.title())
    expect(await page.locator('link[rel=canonical]').getAttribute('href')).toBe(url)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  }
  expect(titles.size).toBe(11)
  // Copy can't work before the app loads, so the ready-made page doesn't offer it.
  await page.goto('/guides/appointment-messages')
  await expect(page.locator('#static pre').first()).toBeVisible()
  await expect(page.locator('#static button').first()).toBeHidden()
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
  await page.goto('guides/appointment-messages')
  await expect(page.getByRole('button', { name: /^Copy / }).first()).toBeVisible()
  expect(errors).toEqual([])
})

// The embed on "someone else's website": a real little server on another origin that loads our real embed.js.
// (A page faked with page.route has no address, and Chrome then refuses it access to this computer.)
async function shop(page: import('@playwright/test').Page, site: string, body: string) {
  const server = createServer((_req, res) => { res.setHeader('Content-Type', 'text/html'); res.end(`<!doctype html><title>Shop</title><body><h1>My shop</h1>${body}<script>window.got=[];document.addEventListener('avasara:booked',e=>got.push(e.detail))</script><script async src="${site}embed.js"></script>`) })
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
  page.once('close', () => server.close())
  await page.goto(`http://127.0.0.1:${(server.address() as { port: number }).port}/`)
}

// A page inside a frame loads its own copy of the app; on a busy machine (a full local run) that can take over 5 s.
const FRAME_LOAD = { timeout: 20_000 }

test('embed: books inside another website, grows to fit, reports the booking without guest details', async ({ page, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await shop(page, baseURL!, '<div data-avasara="priya" data-meeting="intro"></div>')
  const f = page.frameLocator('iframe[title="Book a time"]')
  await expect(f.getByRole('heading', { name: 'Pick a time' })).toBeVisible(FRAME_LOAD) // data-meeting went straight to its times
  const fits = () => page.locator('iframe').evaluate((el) => (el as HTMLIFrameElement).getBoundingClientRect().height)
  await f.getByRole('group', { name: /times$/ }).getByRole('button').first().click()
  await f.getByRole('button', { name: /^Continue/ }).click()
  await f.getByLabel('Name').fill('Rahul Verma')
  await f.getByLabel('Email').fill('rahul@example.com')
  await expect.poll(fits).not.toBe(640) // the frame follows its content
  expect(await f.locator('html').evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1)
  await f.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(f.getByRole('heading', { name: "You're booked" })).toBeVisible()
  const got = await page.evaluate(() => (window as unknown as { got: object[] }).got)
  expect(got).toHaveLength(1)
  expect(Object.keys(got[0]).sort()).toEqual(['end', 'meeting', 'start'])
  for (const a of await f.locator('a').all()) expect(await a.getAttribute('target'), await a.textContent() ?? '').toBe('_blank')
  expect(errors).toEqual([])
})

test('embed: the pop-up opens from a button and closes with Escape', async ({ page, baseURL }) => {
  await shop(page, baseURL!, `<a href="${baseURL}u/priya" data-avasara-popup="priya">Book a time</a>`)
  await page.getByRole('link', { name: 'Book a time' }).click()
  await expect(page.frameLocator('dialog iframe').getByRole('heading', { level: 1 })).toBeVisible(FRAME_LOAD)
  await page.getByRole('button', { name: 'Close' }).focus()
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toHaveCount(0)
})

test('embed: every other page refuses to show inside another website', async ({ page, baseURL }) => {
  for (const path of ['u/priya', 'login', 'app', 'b/00000000-0000-4000-8000-000000000000', 'embed/../app']) {
    // It may break out so fast that it interrupts the shop page still loading: also a refusal.
    await shop(page, baseURL!, `<iframe src="${baseURL}${path}"></iframe>`).catch((e: Error) => { if (!e.message.includes('interrupted')) throw e })
    // Hidden in the frame, or (where the browser allows it) the whole tab moves to our own page.
    await expect.poll(async () => page.url().startsWith(baseURL!) || await page.frameLocator('iframe').locator('html').isHidden().catch(() => false), { message: path }).toBe(true)
  }
})

test('clean links: "Still coming?" keeps its token after the #, so opening it tells no server', async ({ page }) => {
  await page.goto('login')
  await page.getByRole('button', { name: 'Continue with Google' }).click()
  await page.getByLabel('Your name').fill('Anita Rao')
  await page.getByLabel('Link name').fill('anita')
  await expect(page.getByText('Available')).toBeVisible()
  await page.getByRole('button', { name: /^Next/ }).click()
  await page.getByRole('button', { name: 'Every day 10–6' }).click()
  await page.getByRole('button', { name: /^Next/ }).click()
  await page.getByRole('button', { name: 'Create my link' }).click()
  await expect(page.getByRole('region', { name: /Today and tomorrow/ })).toBeVisible()
  await page.goto('u/anita')
  await page.getByRole('group', { name: /times$/ }).getByRole('button').first().click()
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.getByLabel('Name').fill('Rahul Verma')
  await page.getByLabel('Email').fill('rahul@example.com')
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByRole('heading', { name: "You're booked" })).toBeVisible()
  await page.goto('app')
  const remind = page.getByRole('link', { name: 'Remind Rahul Verma by email' })
  await expect(remind).toHaveAttribute('href', /Still%20coming%3F/)
  const link = /tap here: (\S+)/.exec(decodeURIComponent((await remind.getAttribute('href'))!))![1]
  expect(link).toMatch(/\/c\/[0-9a-f-]{36}#[0-9a-f]{32}$/)
  const asked: string[] = []
  page.on('request', (r) => asked.push(r.method() + r.url() + (r.postData() ?? '')))
  await page.goto('about:blank')
  await page.goto(link)
  await page.getByRole('button', { name: 'Yes, I’m coming' }).click()
  await expect(page.getByRole('heading', { name: /^Thanks\. Anita/ })).toBeVisible()
  expect(asked.join('\n').replaceAll(link, '')).not.toContain(link.split('#')[1])
})
