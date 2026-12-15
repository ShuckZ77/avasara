import { expect, test } from './fixtures'

test('the demo page books, and its private link stays under /demo', async ({ page }) => {
  await page.goto('#/')
  await page.getByRole('link', { name: 'See a booking page' }).first().click()
  await expect(page).toHaveURL(/#\/demo$/)
  await page.getByRole('button', { name: /Intro call/ }).click()
  await page.getByRole('group', { name: /times$/ }).getByRole('button').first().click()
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.getByLabel('Name').fill('Rahul Verma')
  await page.getByLabel('Email').fill('rahul@example.com')
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByRole('heading', { name: "You're booked" })).toBeVisible()
  await page.getByRole('link', { name: 'Manage booking' }).click()
  await expect(page).toHaveURL(/#\/demo\/b\/[0-9a-f-]{36}\/[0-9a-f]{32}$/)
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel booking' }).click()
  await page.getByRole('link', { name: /Book a new time with Tony/ }).click()
  await expect(page).toHaveURL(/#\/demo$/)
  // Analytics keep the route pattern, never the private token.
  const events = await page.evaluate(() => localStorage.getItem('avasara-events') ?? '')
  expect(events).toContain('/demo/b/:id')
  expect(events).not.toMatch(/[0-9a-f]{32}/)
})
