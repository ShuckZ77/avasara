import { expect, NOW, test, type Page } from './fixtures'

async function setUpHost(page: Page, handle: string) {
  await page.goto('#/login')
  await page.getByRole('button', { name: 'Continue with Google' }).click()
  await page.getByLabel('Your name').fill('Anita Rao')
  await page.getByLabel('Link name').fill(handle)
  await expect(page.getByText('Available')).toBeVisible()
  await page.getByRole('button', { name: /^Next/ }).click()
  await page.getByRole('button', { name: /^Next/ }).click()
  await page.getByRole('button', { name: 'Create my link' }).click()
  await expect(page.getByRole('heading', { name: 'Your link is ready' })).toBeVisible()
}

test('host edits meetings, hours, days off and profile; changes show on the booking page', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await setUpHost(page, 'anita')
  const menu = page.getByRole('navigation', { name: 'Host menu' })

  // Meetings: add a 60-minute session, then pause the first one.
  await menu.getByRole('link', { name: 'Meetings' }).click()
  await page.getByRole('button', { name: 'New meeting type' }).click()
  await page.getByLabel('Name', { exact: true }).fill('Exam prep')
  await page.getByRole('button', { name: '60 min' }).click()
  await page.getByRole('button', { name: 'Add meeting type' }).click()
  await expect(page.getByText('Saved')).toBeVisible()
  await expect(page.getByText('Exam prep')).toBeVisible()
  await page.getByRole('button', { name: 'Pause Intro call' }).click()
  await expect(page.getByText('Paused', { exact: true })).toBeVisible()

  // Hours: add a day off.
  await menu.getByRole('link', { name: 'Hours' }).click()
  const future = new Date(NOW.getTime() + 10 * 86_400_000).toISOString().slice(0, 10)
  await page.getByLabel('Date').fill(future)
  await page.getByRole('button', { name: 'Add day off' }).click()
  await expect(page.getByRole('list', { name: 'Upcoming days off' }).getByRole('listitem')).toHaveCount(1)

  // Profile: new headline and link name; the old link stops working.
  await menu.getByRole('link', { name: 'Profile' }).click()
  await page.getByLabel('Headline').fill('Maths tutor · Pune')
  await page.getByLabel('Link name').fill('anita-maths')
  await expect(page.getByText(/old link .*will stop working/)).toBeVisible()
  await page.getByRole('button', { name: 'Save profile' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Change link' }).click()
  await expect(page.getByText('Saved')).toBeVisible()

  // The booking page reflects it all: new link, headline, only the active meeting.
  await page.goto('#/u/anita-maths')
  await expect(page.getByText('Maths tutor · Pune')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Pick a time' })).toBeVisible() // one active meeting -> straight to times
  await expect(page.getByText('Exam prep').filter({ visible: true }).first()).toBeVisible()
  await page.goto('#/u/anita')
  await expect(page.getByRole('heading', { name: 'No booking page here yet' })).toBeVisible()
  expect(errors).toEqual([])
})

test('a phone-call meeting asks the guest for a number; the confirmation needs no Meet link', async ({ page }) => {
  await setUpHost(page, 'anita')
  await page.getByRole('navigation', { name: 'Host menu' }).getByRole('link', { name: 'Meetings' }).click()
  await page.getByRole('button', { name: 'Edit Intro call' }).click()
  await page.getByRole('button', { name: 'Phone call' }).click()
  await expect(page.getByText('You call the guest.')).toBeVisible()
  await page.getByRole('button', { name: /^Save/ }).click()
  await expect(page.getByText('Saved')).toBeVisible()

  await page.goto('#/u/anita')
  await page.getByRole('group', { name: /times$/ }).getByRole('button').first().click()
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.getByLabel('Name').fill('Rahul Verma')
  await page.getByLabel('Email').fill('rahul@example.com')
  await expect(page.getByText('Anita will call you on this number.')).toBeVisible()
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByText('Enter the number Anita should call.')).toBeVisible()
  await page.getByLabel('Phone').fill('+91 98765 43210')
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByRole('heading', { name: "You're booked" })).toBeVisible()
})
