import { expect, test } from './fixtures'

test('a guest books; the host sees it on Home and in Bookings, cancels it, and the time is free again', async ({ page }) => {
  // Host sets up.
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

  // A guest books with phone + notes.
  await page.goto('#/u/anita')
  const firstTime = page.getByRole('group', { name: /times$/ }).getByRole('button').first()
  const picked = (await firstTime.textContent())!.trim()
  await firstTime.click()
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.getByLabel('Name').fill('Rahul Verma')
  await page.getByLabel('Email').fill('rahul@example.com')
  await page.getByLabel('Phone (optional)').fill('+91 98765 43210')
  await page.getByLabel(/Anything to share/).fill('Algebra help')
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByRole('heading', { name: "You're booked" })).toBeVisible()

  // Host Home shows it.
  await page.goto('#/app')
  await expect(page.getByRole('region', { name: 'Upcoming' }).or(page.locator('section[aria-labelledby="h-bookings"]'))).toContainText('Rahul Verma')
  // The link first, then the next meetings (owner's order, 2 Jan 2027).
  const top = async (sel: string) => (await page.locator(sel).boundingBox())!.y
  expect(await top('section[aria-labelledby="h-link"]')).toBeLessThan(await top('section[aria-labelledby="h-bookings"]'))

  // The host's own page is not something they attend.
  await page.goto('#/app/bookings?show=attending')
  await expect(page.getByText('Nothing to attend yet')).toBeVisible()

  // Bookings page: details, then cancel.
  await page.getByRole('navigation', { name: 'Host menu' }).getByRole('link', { name: 'Bookings' }).click()
  await expect(page.getByText('Algebra help')).toBeVisible()
  await expect(page.getByRole('link', { name: '+91 98765 43210' })).toHaveAttribute('href', 'https://wa.me/919876543210')
  // A private note: saved, still there after a reload, its link clickable, and never on the guest's side.
  await page.getByRole('button', { name: 'Add a note for Rahul Verma' }).click()
  await page.getByLabel(/Private note/).fill('Weak in fractions https://example.com/plan')
  await page.getByRole('button', { name: 'Save note' }).click()
  await expect(page.getByRole('button', { name: 'Edit note for Rahul Verma' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('link', { name: 'https://example.com/plan' })).toHaveAttribute('rel', /noopener/)
  // The host moves it: the guest's time picker, then a ready message to the guest on WhatsApp.
  await page.getByRole('link', { name: 'Move booking with Rahul Verma' }).click()
  await expect(page.getByRole('heading', { name: 'Move Rahul Verma’s booking' })).toBeVisible()
  await page.getByRole('group', { name: /times$/ }).getByRole('button').first().click()
  await page.getByRole('button', { name: /^Move to/ }).click()
  await expect(page.getByRole('heading', { name: /^Moved to/ })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Tell Rahul on WhatsApp' })).toHaveAttribute('href', /^https:\/\/wa\.me\/919876543210\?text=.*Reason/)
  await page.getByRole('link', { name: 'Back to Bookings' }).click()

  await page.getByRole('button', { name: 'Cancel booking with Rahul Verma' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel booking' }).click()
  await expect(page.getByText('No upcoming bookings')).toBeVisible()
  await expect(page.getByRole('status').getByRole('link', { name: 'Tell Rahul on WhatsApp' })).toHaveAttribute('href', /pick%20another%20time/)
  await page.getByRole('tab', { name: /cancelled/i }).click()
  await expect(page.getByText('Rahul Verma', { exact: true })).toBeVisible()

  // The time is bookable again.
  await page.goto('#/u/anita')
  await expect(page.getByRole('group', { name: /times$/ }).getByRole('button', { name: picked, exact: true })).toBeVisible()
})
