// Phone tour: walks every key screen on an iPhone (Safari's engine) and an Android phone (Chrome), fails on sideways
// scrolling or page errors and squashed circles, and saves a picture of each screen to test-results/tour. Run after major changes:
//   pnpm tour        (first time: pnpm exec playwright install webkit)
import { expect, test } from './fixtures'

test('phone tour', async ({ page }, info) => {
  test.setTimeout(120_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  const shot = async (name: string) => {
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect.soft(over, `${name} scrolls sideways`).toBeLessThanOrEqual(0)
    // Circles stay round: a squeezed one turns into an oval (it needs shrink-0).
    const ovals = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.rounded-full')]
      .filter((e) => /(^|\s)size-[\d.]+(\s|$)/.test(e.className) && Math.abs(e.offsetWidth - e.offsetHeight) > 1).map((e) => e.className))
    expect.soft(ovals, `${name} has squashed circles`).toEqual([])
    await page.waitForTimeout(350) // let the entrance animation finish
    await page.screenshot({ path: `test-results/tour/${info.project.name}-${name}.png`, fullPage: true })
  }

  await page.goto('#/'); await shot('01-landing')
  await page.goto('#/login'); await shot('02-sign-in')
  await page.getByRole('button', { name: 'Continue with Google' }).click()
  await page.getByLabel('Your name').fill('Anita Rao'); await page.getByLabel('Link name').fill('anita')
  await expect(page.getByText('Available')).toBeVisible(); await shot('03-setup-link')
  await page.getByRole('button', { name: /^Next/ }).click(); await page.getByRole('button', { name: 'Every day 10–6' }).click(); await shot('04-setup-hours')
  await page.getByRole('button', { name: /^Next/ }).click(); await page.getByRole('button', { name: 'Demo class' }).click(); await shot('05-setup-meeting')
  await page.getByRole('button', { name: 'Create my link' }).click()
  await page.getByRole('button', { name: /QR code/ }).click(); await shot('06-home')

  await page.goto('#/app/meetings'); await page.getByRole('button', { name: 'New meeting type' }).click()
  await page.getByRole('button', { name: 'Interview' }).click(); await page.getByRole('button', { name: /^Message in the invite/ }).click(); await page.getByLabel(/^Your message/).fill('Hi {guest}, see you soon.\n{host}'); await shot('07-meeting-editor')
  await page.getByRole('button', { name: 'Add meeting type' }).click(); await page.getByRole('button', { name: 'Pause Interview' }).click()
  await expect(page.getByText(/is paused. Guests/)).toBeVisible(); await shot('08-meetings')
  await page.getByRole('button', { name: 'Delete Interview' }).click(); await expect(page.getByRole('dialog')).toBeVisible(); await shot('09-confirm')
  await page.getByRole('button', { name: 'Keep it' }).click()

  await page.goto('#/u/anita'); await page.getByRole('group', { name: /times$/ }).getByRole('button').first().click(); await shot('10-guest-times')
  await page.getByRole('button', { name: /^Continue/ }).click(); await page.getByLabel('Name').fill('Rahul Verma'); await page.getByLabel('Email').fill('rahul@example.com')
  await page.getByLabel(/^Phone/).fill('+91 98765 43210'); await shot('11-guest-details')
  await page.getByRole('button', { name: 'Confirm booking' }).click(); await expect(page.getByRole('heading', { name: "You're booked" })).toBeVisible(); await shot('12-guest-booked')
  await page.getByRole('link', { name: 'Manage booking' }).click(); await expect(page.getByRole('heading', { name: 'Your booking' })).toBeVisible(); await shot('13-guest-private-page')

  for (const [name, path] of [['14-bookings', 'bookings'], ['15-hours', 'hours'], ['16-insights', 'insights'], ['17-profile', 'profile'], ['17-website', 'connect']]) {
    await page.goto(`#/app/${path}`); await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    if (path === 'insights') await page.getByRole('button', { name: 'Good to know' }).click()
    if (path === 'bookings') { await page.getByRole('button', { name: /^Add a note/ }).click(); await page.getByLabel(/Private note/).fill('Bring last term\'s report. https://drive.google.com/file/d/example'); await page.getByRole('button', { name: 'Save note' }).click(); await expect(page.getByRole('button', { name: /^Edit note/ })).toBeVisible() }
    await shot(name)
  }
  await page.goto('#/app/bookings'); await page.getByRole('link', { name: /^Move booking with/ }).first().click()
  await expect(page.getByRole('group', { name: /times$/ })).toBeVisible(); await shot('14-move')
  await page.goto('#/app/bookings?show=attending'); await expect(page.getByText(/Nothing to attend yet|with Tony/).first()).toBeVisible(); await shot('14-attending')
  await page.goto('#/developers'); await shot('19-developers')
  await page.goto('#/status'); await shot('19-status')
  for (const g of ['calendly-alternative', 'whatsapp-booking-link', 'tutors-and-coaches', 'doctors-and-clinics', 'appointment-messages', 'google-calendar-booking-page']) { await page.goto(`#/guides/${g}`); await shot(`18-${g}`) }

  // Tablet width, where the host pages once got too cramped.
  await page.setViewportSize({ width: 768, height: 1024 })
  for (const [name, path] of [['20-tablet-home', ''], ['20-tablet-bookings', '/bookings'], ['20-tablet-meetings', '/meetings']]) {
    await page.goto(`#/app${path}`); await expect(page.getByRole('heading', { level: 1 })).toBeVisible(); await shot(name)
  }
  expect(errors).toEqual([])
})
