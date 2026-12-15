import { expect, test } from './fixtures'

test('guest reschedules and cancels via the private link; a tampered link is refused', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto('#/u/priya')
  await page.getByRole('button', { name: /Intro call/ }).click()
  await page.getByRole('group', { name: /times$/ }).getByRole('button').first().click()
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.getByLabel('Name').fill('Rahul Verma')
  await page.getByLabel('Email').fill('rahul@example.com')
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByRole('heading', { name: "You're booked" })).toBeVisible()

  // Open the private manage link from the confirmation.
  await page.getByRole('link', { name: 'Manage booking' }).click()
  await expect(page.getByRole('heading', { name: 'Your booking' })).toBeVisible()
  await expect(page.getByText('Intro call with Tony Stark')).toBeVisible()
  await expect(page.getByText('A free first chat to see if we are a good fit.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Add to Google Calendar' })).toHaveAttribute('href', /Intro\+call\+with\+Tony\+Stark/)
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Download invite/ }).click()])
  expect(file.suggestedFilename()).toBe('avasara-booking.ics')
  const manageUrl = page.url()
  expect(manageUrl).toMatch(/#\/b\/[0-9a-f-]{36}\/[0-9a-f]{32}$/)

  // Reschedule to another free time.
  await page.getByRole('button', { name: 'Reschedule' }).click()
  await expect(page.getByRole('heading', { name: 'Pick a new time' })).toBeVisible()
  const times = page.getByRole('group', { name: /times$/ }).getByRole('button')
  await times.first().click() // the current time is never listed, so any listed time is a real move
  await page.getByRole('button', { name: /^Move to/ }).click()
  await expect(page.getByRole('status')).toContainText('Your booking is moved')

  // Cancel.
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel booking' }).click()
  await expect(page.getByRole('heading', { name: 'Booking cancelled' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Add to Google Calendar' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /Book a new time with Tony/ })).toBeVisible()

  // A tampered token is refused.
  await page.goto(manageUrl.replace(/[0-9a-f]{32}$/, '0'.repeat(32)))
  await expect(page.getByRole('heading', { name: 'Link not valid' })).toBeVisible()

  // Analytics never stored the secret token.
  const events = await page.evaluate(() => localStorage.getItem('avasara-events') ?? '')
  const token = manageUrl.split('/').pop()!
  expect(events).not.toContain(token)
  expect(events).toContain('/b/:id')
  expect(errors).toEqual([])
})
