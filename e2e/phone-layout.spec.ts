// Phone layout guard: on a small Android-size screen (360 px), no key screen may scroll sideways.
// (Owner rule: check phone view with every UI change; guests mostly arrive from WhatsApp on phones.)
import { expect, test } from './fixtures'

test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true })

const noSidewaysScroll = async (page: import('@playwright/test').Page, where: string) => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow, `${where} scrolls sideways by ${overflow}px`).toBeLessThanOrEqual(0)
}

test('key screens fit a 360 px phone', async ({ page }) => {
  await page.goto('#/'); await noSidewaysScroll(page, 'landing')
  await page.goto('#/demo')
  await page.getByRole('button', { name: /Intro call/ }).click()
  await page.getByRole('group', { name: /times$/ }).getByRole('button').first().click()
  await noSidewaysScroll(page, 'booking: times')
  await page.getByRole('button', { name: /^Continue/ }).click(); await noSidewaysScroll(page, 'booking: details')
  await page.getByLabel('Name').fill('Rahul Verma'); await page.getByLabel('Email').fill('rahul@example.com')
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByRole('heading', { name: "You're booked" })).toBeVisible(); await noSidewaysScroll(page, 'booking: done')
  await page.getByRole('link', { name: 'Manage booking' }).click(); await noSidewaysScroll(page, 'manage')
  await page.goto('#/login'); await page.getByRole('button', { name: 'Continue with Google' }).click()
  await page.getByLabel('Your name').fill('Anita Rao'); await page.getByLabel('Link name').fill('anita')
  await expect(page.getByText('Available')).toBeVisible(); await noSidewaysScroll(page, 'setup')
  await page.getByRole('button', { name: /^Next/ }).click(); await page.getByRole('button', { name: 'Every day 10–6' }).click()
  await noSidewaysScroll(page, 'setup: hours')
  await page.getByRole('button', { name: /^Next/ }).click(); await page.getByLabel('Meeting name').fill('Maths tuition')
  await page.getByRole('button', { name: 'Create my link' }).click()
  await expect(page.getByRole('heading', { name: 'Your link is ready' })).toBeVisible(); await noSidewaysScroll(page, 'host home')
  for (const path of ['#/app/bookings', '#/app/meetings', '#/app/hours', '#/app/insights', '#/app/connect', '#/developers', '#/app/profile', '#/privacy', '#/status', '#/guides/calendly-alternative', '#/guides/whatsapp-booking-link', '#/guides/tutors-and-coaches', '#/guides/doctors-and-clinics', '#/guides/appointment-messages', '#/guides/google-calendar-booking-page']) {
    await page.goto(path); await expect(page.getByRole('heading', { level: 1 })).toBeVisible(); await noSidewaysScroll(page, path)
  }
})

test('the front page keeps its lines when the heading font arrives late', async ({ page }) => {
  let arrive = () => {}
  const late = new Promise<void>((done) => { arrive = done })
  await page.route(/\.woff2$/, async (route) => { await late; await route.continue() })
  await page.goto('#/', { waitUntil: 'commit' })
  const heading = page.getByRole('heading', { level: 1 })
  await expect(heading).toBeVisible()
  // The stand-in is the phone's own serif (styles/fonts.css); a computer without Georgia has nothing to compare.
  const georgia = await page.evaluate(() => new FontFace('probe', 'local("Georgia Bold"), local("Georgia-Bold")').load().then(() => true, () => false))
  test.skip(!georgia, 'no Georgia on this computer')
  const height = () => heading.evaluate((h) => h.getBoundingClientRect().height)
  const before = await height()
  arrive()
  await expect.poll(() => page.evaluate(() => [...document.fonts].some((f) => f.family.replaceAll('"', '') === 'Fraunces' && f.status === 'loaded'))).toBe(true)
  expect(await height()).toBe(before)
})
