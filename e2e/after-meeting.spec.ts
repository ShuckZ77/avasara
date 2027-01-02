import { expect, NOW, test } from './fixtures'

const HOUR = 3_600_000

test('offer times, remind, mark who came, book the next one and tell them', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto('#/login')
  await page.getByRole('button', { name: 'Continue with Google' }).click()
  await page.getByLabel('Your name').fill('Anita Rao')
  await page.getByLabel('Link name').fill('anita')
  await expect(page.getByText('Available')).toBeVisible()
  await page.getByRole('button', { name: /^Next/ }).click()
  await page.getByRole('button', { name: 'Every day 10–6' }).click()
  await page.getByRole('button', { name: /^Next/ }).click()
  await page.getByRole('button', { name: 'Create my link' }).click()

  // Offer times: two free times, in a text with the link.
  await page.getByRole('button', { name: 'Offer times' }).click()
  const offer = page.getByRole('region', { name: 'Offer times' })
  const times = offer.getByRole('group', { name: /times$/ }).getByRole('button', { name: /\d:\d/ })
  await times.nth(0).click()
  await times.nth(1).click()
  await expect(offer.getByText('2 of 3 picked')).toBeVisible()
  await expect(offer.getByRole('link', { name: 'Open in WhatsApp' })).toHaveAttribute('href', /^https:\/\/wa\.me\/\?text=.*can't%20hold%20these%20times/)

  // A guest books today.
  await page.goto('#/u/anita')
  await page.getByRole('group', { name: /times$/ }).getByRole('button').first().click()
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.getByLabel('Name').fill('Rahul Verma')
  await page.getByLabel('Email').fill('rahul@example.com')
  await page.getByLabel('Phone (optional)').fill('+91 98765 43210')
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByRole('heading', { name: "You're booked" })).toBeVisible()

  // My Home: remind. WhatsApp itself is not opened by this test.
  await page.context().route('https://wa.me/**', (r) => r.fulfill({ body: 'ok' }))
  await page.goto('#/app')
  const today = page.getByRole('region', { name: /Today and tomorrow/ })
  const [chat] = await Promise.all([page.waitForEvent('popup'), today.getByRole('link', { name: 'Remind Rahul Verma on WhatsApp' }).click()])
  expect(chat.url()).toContain('wa.me/919876543210')
  await chat.close()
  await expect(today.getByText(/^Opened 9:00/)).toBeVisible()

  // That evening: mark, then book the next one. The mark survives a reload.
  await page.clock.setFixedTime(new Date(NOW.getTime() + 10 * HOUR))
  await page.goto('#/app/bookings')
  await page.reload()
  await page.getByRole('tab', { name: /past/i }).click()
  await page.getByRole('group', { name: 'Did Rahul Verma come?' }).getByRole('button', { name: 'Came' }).click()
  await expect(page.getByText('Marked as came')).toBeAttached()
  await page.reload()
  await page.getByRole('tab', { name: /past/i }).click()
  await expect(page.getByText('Came', { exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Say thank you to Rahul Verma on WhatsApp' })).toHaveAttribute('href', /Thank%20you%20for%20today%2C%20Rahul/)

  await page.getByRole('link', { name: 'Book the next meeting with Rahul Verma' }).click()
  await expect(page.getByText('Booking for Rahul Verma')).toBeVisible()
  await expect(page).toHaveURL(/#\/u\/anita$/)
  await page.getByRole('group', { name: /times$/ }).getByRole('button').first().click()
  await page.getByRole('button', { name: /^Continue/ }).click()
  await expect(page.getByRole('heading', { name: "Rahul's details" })).toBeVisible()
  await expect(page.getByLabel('Email')).toHaveValue('rahul@example.com')
  // Their details are not kept in the browser's history.
  expect(await page.evaluate(() => JSON.stringify(history.state))).not.toContain('rahul')
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByRole('heading', { name: 'Booked for Rahul' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Tell Rahul on WhatsApp' })).toHaveAttribute('href', /To%20move%20or%20cancel/)
  expect(errors).toEqual([])
})
