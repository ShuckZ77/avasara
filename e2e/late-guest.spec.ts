import { expect, NOW, test } from './fixtures'

test('a guest sees the time limit, can’t move after it, and says "I can’t come"; the host sees a late cancel', async ({ page }) => {
  // Host sets up, and gives guests until 4 hours before.
  await page.goto('#/login')
  await page.getByRole('button', { name: 'Continue with Google' }).click()
  await page.getByLabel('Your name').fill('Anita Rao')
  await page.getByLabel('Link name').fill('anita')
  await expect(page.getByText('Available')).toBeVisible()
  await page.getByRole('button', { name: /^Next/ }).click()
  await page.getByRole('button', { name: 'Every day 10–6' }).click()
  await page.getByRole('button', { name: /^Next/ }).click()
  await page.getByRole('button', { name: 'Create my link' }).click()
  await page.getByRole('navigation', { name: 'Host menu' }).getByRole('link', { name: 'Meetings' }).click()
  await page.getByRole('button', { name: /^Edit / }).click()
  const rules = page.getByRole('button', { name: /^Booking rules/ })
  await expect(rules).toContainText('changes until 24 hours before')
  await rules.click()
  await page.getByLabel('Guests can move or cancel until').selectOption('4 hours before')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByRole('form')).toHaveCount(0)

  // A guest books the last time today (17:30), so the limit is 13:30.
  await page.goto('#/u/anita')
  await page.getByRole('button', { name: /^Evening/ }).click()
  await page.getByRole('group', { name: 'Evening times' }).getByRole('button').last().click()
  await page.getByRole('button', { name: /^Continue/ }).click()
  await expect(page.getByText(/^You can move or cancel until .*1:30/)).toBeVisible()
  await page.getByLabel('Name').fill('Rahul Verma')
  await page.getByLabel('Email').fill('rahul@example.com')
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByText(/You can do this until .*1:30/)).toBeVisible()
  await page.getByRole('link', { name: 'Manage booking' }).click()
  await expect(page.getByText(/^You can move or cancel until/)).toBeVisible()

  // The page stays open past the limit: nothing changes, and it says why.
  await page.clock.setFixedTime(new Date(NOW.getTime() + 6 * 3_600_000)) // 15:00
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel booking' }).click()
  await expect(page.getByRole('alert')).toContainText('nothing has changed')
  await expect(page.getByText(/too late to move this here\. Changes closed on .*1:30/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reschedule' })).toHaveCount(0)
  await page.getByRole('button', { name: 'I can’t come' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'I can’t come' }).click()
  await expect(page.getByRole('heading', { name: 'Booking cancelled' })).toBeVisible()

  await page.goto('#/app/bookings')
  await page.getByRole('tab', { name: /cancelled/i }).click()
  await expect(page.getByText('Cancelled late')).toBeVisible()
})
