import { expect, NOW, test, type Page } from './fixtures'

async function setUp(page: Page) {
  await page.goto('#/login')
  await page.getByRole('button', { name: 'Continue with Google' }).click()
  await page.getByLabel('Your name').fill('Anita Rao')
  await page.getByLabel('Link name').fill('anita')
  await expect(page.getByText('Available')).toBeVisible()
  await page.getByRole('button', { name: /^Next/ }).click()
  await page.getByRole('button', { name: 'Every day 10–6' }).click()
  await page.getByRole('button', { name: /^Next/ }).click()
  await page.getByRole('button', { name: 'Create my link' }).click()
  await expect(page.getByText('No upcoming bookings')).toBeVisible()
}
async function book(page: Page, name: string) {
  await page.goto('#/u/anita')
  await page.getByRole('group', { name: /times$/ }).getByRole('button').first().click()
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.getByLabel('Name').fill(name)
  await page.getByLabel('Email').fill('guest@example.com')
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByRole('heading', { name: "You're booked" })).toBeVisible()
}
/** A later visit: a new page load, as when the host comes back. */
async function visit(page: Page, minutes: number, hash: string) {
  await page.clock.setFixedTime(new Date(NOW.getTime() + minutes * 60_000))
  await page.goto('about:blank')
  await page.goto(hash)
}

test('"New" beside bookings made since the last visit; an alert\'s link opens that booking; no alerts card in the demo', async ({ page }) => {
  await setUp(page)
  await book(page, 'Rahul Verma')
  await visit(page, 5, '#/app')
  await expect(page.getByText('New', { exact: true })).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'Alerts on this device' })).toHaveCount(0)
  await visit(page, 10, '#/app/bookings')
  await expect(page.getByText('Rahul Verma', { exact: true })).toBeVisible()
  await expect(page.getByText('New', { exact: true })).toHaveCount(0)

  await book(page, 'Asha Nair')
  await visit(page, 15, '#/app/bookings')
  const asha = page.getByRole('listitem').filter({ hasText: 'Asha Nair' })
  await expect(asha.getByText('New', { exact: true })).toBeVisible()
  await expect(page.getByText('New', { exact: true })).toHaveCount(1)

  // The address an alert opens: the card is outlined and in focus, and the address is plain again.
  const id = (await asha.getByRole('link', { name: 'Move booking with Asha Nair' }).getAttribute('href'))!.match(/bookings\/([^/]+)\/move/)![1]
  await page.goto('about:blank')
  await page.goto(`#/app/bookings?b=${id}`)
  await expect(asha).toBeFocused()
  await expect(page).toHaveURL(/#\/app\/bookings$/)
})

test('the service worker shows an alert in a real browser, and a second change replaces the first', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'uses the Chrome debugging protocol')
  await context.grantPermissions(['notifications'])
  await page.goto('')
  const scope = await page.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); return (await navigator.serviceWorker.ready).scope })
  // https://chromedevtools.github.io/devtools-protocol/tot/ServiceWorker/#method-deliverPushMessage
  const cdp = await context.newCDPSession(page)
  const id = new Promise<string>((r) => cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => { const x = e.registrations.find((y) => y.scopeURL === scope); if (x) r(x.registrationId) }))
  await cdp.send('ServiceWorker.enable')
  for (const title of ['New booking', 'Booking moved']) {
    // A busy computer can lose a push, so send it again until it shows: the same tag replaces, never doubles.
    await expect(async () => {
      await cdp.send('ServiceWorker.deliverPushMessage', { origin: new URL(scope).origin, registrationId: await id, data: JSON.stringify({ title, body: 'Rahul Verma, Demo class, Mon 4 Jan, 11:00 AM', url: '/app/bookings?b=b1', tag: 'b1' }) })
      expect(await page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => n.title))).toEqual([title])
    }).toPass({ timeout: 15_000 })
  }
})
