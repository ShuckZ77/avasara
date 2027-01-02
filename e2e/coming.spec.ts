import { expect, test, type Page } from './fixtures'

const question = (page: Page) => page.getByRole('heading', { name: 'Are you still coming?' })

test('"Still coming?": the reminder carries the link, opening it saves nothing, yes and "I can’t come" reach the host', async ({ page }) => {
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
  await expect(page.getByRole('region', { name: /Today and tomorrow/ })).toBeVisible()

  await page.goto('#/u/anita')
  await page.getByRole('group', { name: /times$/ }).getByRole('button').first().click()
  await page.getByRole('button', { name: /^Continue/ }).click()
  await page.getByLabel('Name').fill('Rahul Verma')
  await page.getByLabel('Email').fill('rahul@example.com')
  await page.getByLabel('Phone (optional)').fill('+91 98765 43210')
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByRole('heading', { name: "You're booked" })).toBeVisible()

  // The link, as it stands in the host's WhatsApp text.
  await page.goto('#/app')
  const remind = page.getByRole('link', { name: 'Remind Rahul Verma on WhatsApp' })
  await expect(remind).toHaveAttribute('href', /Still%20coming%3F/)
  const text = new URL((await remind.getAttribute('href'))!).searchParams.get('text')!
  const link = /Please tap here: (\S+)/.exec(text)![1]
  expect(link).toMatch(/#\/c\/[0-9a-f-]{36}\/[0-9a-f]{32}$/)

  await page.goto(link)
  await expect(question(page)).toBeFocused()
  await expect(page).toHaveTitle('Your booking | Avasara')
  await page.keyboard.press('Enter') // a stray key answers nothing
  await page.reload()
  await expect(question(page)).toBeVisible()
  await page.goto('#/app/bookings')
  await expect(page.getByText('Rahul Verma').first()).toBeVisible()
  await expect(page.getByText('Said yes')).toHaveCount(0)

  await page.goto(link)
  await page.getByRole('button', { name: 'Yes, I’m coming' }).click()
  await expect(page.getByRole('heading', { name: 'Thanks. Anita can see that you’re coming.' })).toBeFocused()
  await page.goto('#/app/bookings')
  await expect(page.getByText('Said yes')).toBeVisible()

  await page.goto(link)
  await page.getByRole('button', { name: 'I can’t come after all' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'I can’t come' }).click()
  await expect(page.getByRole('heading', { name: 'Your booking is cancelled' })).toBeFocused()
  await page.getByRole('link', { name: 'Pick another time' }).click()
  await expect(page).toHaveURL(/#\/u\/anita$/)
  await expect(page.getByRole('group', { name: /times$/ })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'This booking is already cancelled' })).toBeVisible()
  await page.goto('#/app/bookings')
  await expect(page.getByText('No upcoming bookings')).toBeVisible()

  await page.goto(link.replace(/.{32}$/, '0'.repeat(32)))
  await expect(page.getByRole('heading', { name: 'This link isn’t valid' })).toBeVisible()
  const events = await page.evaluate(() => localStorage.getItem('avasara-events') ?? '')
  expect(events).toContain('/c/:id')
  expect(events).not.toContain(link.slice(-32))
  expect(errors).toEqual([])
})
