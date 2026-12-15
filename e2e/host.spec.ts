import { expect, test } from './fixtures'

test('a host signs in, sets up their link, and a guest can book it', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })

  await page.goto('#/login')
  await page.getByRole('button', { name: 'Continue with Google' }).click()

  // Step 1: link
  await expect(page.getByRole('heading', { name: 'Create your link' })).toBeVisible()
  await page.getByLabel('Your name').fill('Anita Rao')
  await expect(page.getByLabel('Link name')).toHaveValue('anita-rao') // suggested from the name
  await expect(page.getByText('Available')).toBeVisible()
  // A taken name is caught live.
  await page.getByLabel('Link name').fill('priya')
  await expect(page.getByText('That link name is taken. Try another.')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Next/ })).toBeDisabled()
  await page.getByLabel('Link name').fill('anita')
  await expect(page.getByText('Available')).toBeVisible()
  await page.getByRole('button', { name: /^Next/ }).click()

  // Step 2: hours (preset)
  await expect(page.getByRole('heading', { name: 'When can people book you?' })).toBeVisible()
  await page.getByRole('button', { name: 'Every day 10–6' }).click()
  await page.getByRole('button', { name: /^Next/ }).click()

  // Step 3: first meeting
  await page.getByLabel('Meeting name').fill('Maths tuition')
  await page.getByRole('button', { name: '45 min' }).click()
  await page.getByRole('button', { name: 'Create my link' }).click()

  // Home
  await expect(page.getByRole('heading', { name: 'Your link is ready' })).toBeVisible()
  await expect(page.getByText(/#\/u\/anita$/)).toBeVisible()
  await expect(page.getByText('Maths tuition')).toBeVisible()

  // The link works: a guest books it.
  await page.getByRole('link', { name: 'See my page' }).click()
  await expect(page.getByText('Anita Rao')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Pick a time' })).toBeVisible() // one meeting type: straight to times
  await page.getByRole('group', { name: /times$/ }).getByRole('button').first().click()
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.getByLabel('Name').fill('Rahul Verma')
  await page.getByLabel('Email').fill('rahul@example.com')
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByRole('heading', { name: "You're booked" })).toBeVisible()

  // Signed-in hosts skip sign-in next time.
  await page.goto('#/login')
  await expect(page).toHaveURL(/#\/app$/)
  expect(errors).toEqual([])
})
