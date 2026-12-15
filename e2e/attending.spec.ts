import { expect, test } from './fixtures'

test("someone who only books others: sees, moves and cancels their meetings without making a link", async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  // Book the sample host as a guest.
  await page.goto('#/u/priya')
  await page.getByRole('button', { name: /Intro call/ }).click()
  await page.getByRole('group', { name: /times$/ }).getByRole('button').first().click()
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.getByLabel('Name').fill('Rahul Verma')
  await page.getByLabel('Email').fill('rahul@example.com')
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByRole('heading', { name: "You're booked" })).toBeVisible()

  // Signed out: sign in, then straight to the list, not to setup.
  await page.goto('#/attending')
  await page.getByRole('button', { name: 'Continue with Google' }).click()
  await expect(page.getByRole('heading', { name: 'Meetings you’re attending' })).toBeVisible()
  await page.getByRole('link', { name: /Intro call with Tony Stark/ }).click()

  // Move it, then cancel it, from the account: no private link involved.
  await expect(page.getByText('Only you can open this page')).toBeVisible()
  await page.getByRole('button', { name: 'Reschedule' }).click()
  await page.getByRole('group', { name: /times$/ }).getByRole('button').first().click()
  await page.getByRole('button', { name: /^Move to/ }).click()
  await expect(page.getByRole('status')).toContainText('Your booking is moved')
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel booking' }).click()
  await expect(page.getByRole('heading', { name: 'Booking cancelled' })).toBeVisible()
  await page.getByRole('link', { name: 'I’m attending' }).click()
  await expect(page.getByText('Nothing to attend yet')).toBeVisible()
  await page.getByRole('button', { name: 'Past and cancelled (1)' }).click()
  await expect(page.getByText(/Cancelled/).last()).toBeVisible()

  // Setup offers the way back for anyone who landed there by mistake.
  await page.getByRole('link', { name: 'Create your own link' }).click()
  await page.getByRole('link', { name: /go to I’m attending/ }).click()
  await expect(page.getByRole('heading', { name: 'Meetings you’re attending' })).toBeVisible()
  expect(errors).toEqual([])
})
