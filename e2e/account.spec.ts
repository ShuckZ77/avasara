import { readFileSync } from 'node:fs'
import { expect, test } from './fixtures'

test('a host downloads their data, and can delete the account once no meeting is left', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto('#/login')
  await page.getByRole('button', { name: 'Continue with Google' }).click()
  await page.getByLabel('Your name').fill('Anita Rao')
  await page.getByLabel('Link name').fill('anita')
  await expect(page.getByText('Available')).toBeVisible()
  await page.getByRole('button', { name: /^Next/ }).click()
  await page.getByRole('button', { name: /^Next/ }).click()
  await page.getByRole('button', { name: 'Create my link' }).click()
  await expect(page.getByRole('heading', { name: 'Your link is ready' })).toBeVisible()
  await page.goto('#/u/anita')
  await page.getByRole('group', { name: /times$/ }).getByRole('button').first().click()
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.getByLabel('Name').fill('Rahul Verma')
  await page.getByLabel('Email').fill('rahul@example.com')
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByRole('heading', { name: "You're booked" })).toBeVisible()

  await page.goto('#/app/profile')
  const file = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download my data' }).click()
  const saved = await file
  expect(saved.suggestedFilename()).toBe('avasara-my-data-2027-01-04.json')
  const text = readFileSync(await saved.path(), 'utf8')
  expect(JSON.parse(text)).toMatchObject({ profile: { linkName: 'anita' }, bookings: [{ guestName: 'Rahul Verma', guestEmail: 'rahul@example.com' }] })
  expect(text).not.toMatch(/token|hash/i)

  // A meeting is still to come: the host is sent to Bookings, nothing is deleted.
  const box = page.getByRole('dialog')
  await page.getByRole('button', { name: 'Delete my account' }).click()
  await expect(box.getByText(/You have 1 meeting that is not over/)).toBeVisible()
  await box.getByRole('button', { name: 'Go to Bookings' }).click()
  await page.getByRole('button', { name: /^Cancel/ }).first().click()
  await box.getByRole('button', { name: 'Cancel booking' }).click()
  await expect(page.getByText(/Cancelled Rahul/)).toBeVisible()

  await page.getByRole('navigation', { name: 'Host menu' }).getByRole('link', { name: 'Profile' }).click()
  await page.getByRole('button', { name: 'Delete my account' }).click()
  await expect(box).toBeVisible()
  await page.keyboard.press('Escape') // changed their mind
  await expect(box).toBeHidden()
  await page.getByRole('button', { name: 'Delete my account' }).click()
  await expect(box.getByRole('button', { name: 'Delete for good' })).toBeDisabled()
  await box.getByLabel(/Type your link name/).fill('anita')
  await box.getByRole('button', { name: 'Delete for good' }).click()
  await expect(box.getByRole('heading', { name: 'Your account is deleted' })).toBeVisible()
  await box.getByRole('button', { name: 'Go to the front page' }).click()
  await expect(page).toHaveURL(/#\/$/)
  await expect(page.getByRole('navigation', { name: 'Host menu' })).toHaveCount(0) // the front page is really there
  await page.goto('#/app')
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible() // signed out
  await page.goto('#/u/anita')
  await expect(page.getByRole('heading', { name: 'No booking page here yet' })).toBeVisible()
  expect(errors).toEqual([])
})
