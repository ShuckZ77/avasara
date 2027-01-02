import { expect, test, type Page } from './fixtures'

/** Fail any test whose page logs an error. */
function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  return errors
}

test('landing page explains the product and the demo card works', async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto('#/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('booking link')
  await expect(page.getByText('What people see when they open your link')).toBeVisible()

  // Everything is readable at once, without scrolling to it first.
  for (const name of ['Set it up once. Then let it work.', 'From a chat to your calendar.', 'Small details, quietly handled.']) {
    await expect(page.getByRole('heading', { level: 2, name })).toHaveCSS('opacity', '1')
  }
  await expect(page.getByRole('figure')).toHaveCount(3)

  const card = page.getByRole('region', { name: 'Try the booking page' })
  await card.getByRole('button', { name: /Next available/ }).click()
  await card.getByRole('button', { name: /^Book / }).click()
  await expect(card.getByRole('heading', { name: "You're booked" })).toBeVisible()
  expect(errors).toEqual([])
})

test('a guest books a meeting end to end, and that time is then gone', async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto('#/u/priya')
  await page.getByRole('button', { name: /Intro call/ }).click()
  await expect(page.getByRole('heading', { name: 'Pick a time' })).toBeVisible()

  const firstTime = page.getByRole('group', { name: /times$/ }).getByRole('button').first()
  const picked = (await firstTime.textContent())!.trim()
  await firstTime.click()
  await page.getByRole('button', { name: /^Continue/ }).click()

  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByText('Enter your name.')).toBeVisible()
  await page.getByLabel('Name').fill('Rahul Verma')
  await page.getByLabel('Email').fill('rahul@example.com')
  await page.getByRole('button', { name: 'Confirm booking' }).click()

  await expect(page.getByRole('heading', { name: "You're booked" })).toBeVisible()
  await expect(page.getByRole('link', { name: /Add to Google Calendar/ })).toHaveAttribute('href', /calendar\.google\.com/)

  await page.getByRole('button', { name: 'Book another time' }).click()
  await expect(page.getByRole('group', { name: /times$/ }).getByRole('button', { name: picked, exact: true })).toHaveCount(0)

  // Analytics recorded the whole funnel for this visit, with no personal data.
  await page.goto('#/stats')
  const booked = page.getByRole('list', { name: 'Funnel steps' }).getByRole('listitem').last()
  await expect(booked).toContainText('Booked')
  await expect(booked).toContainText('1 visit')
  const stored = await page.evaluate(() => localStorage.getItem('avasara-events') ?? '')
  expect(stored).not.toContain('rahul')
  expect(stored).not.toContain('Verma')
  expect(errors).toEqual([])
})

test('dark mode can be switched on and is remembered', async ({ page, isMobile }) => {
  await page.goto('#/')
  if (isMobile) {
    // Phones get one button that cycles System -> Light -> Dark.
    await page.getByRole('button', { name: /^Theme:/ }).click()
    await page.getByRole('button', { name: /^Theme:/ }).click()
  } else {
    await page.getByRole('button', { name: 'Dark', exact: true }).click()
  }
  await expect(page.locator('html')).toHaveClass(/dark/)
  await page.reload()
  await expect(page.locator('html')).toHaveClass(/dark/)
})

test('unknown links explain themselves', async ({ page }) => {
  await page.goto('#/u/nobody-here')
  await expect(page.getByRole('heading', { name: 'No booking page here yet' })).toBeVisible()
  await page.goto('#/no/such/page')
  await expect(page.getByRole('heading', { name: 'This page does not exist' })).toBeVisible()
  // Search engines are told it isn't a real page; going on to a real page takes that away again.
  await expect(page.locator('meta[name="robots"][content="noindex"]')).toHaveCount(1)
  await page.getByRole('link', { name: 'Go home' }).click()
  await expect(page.locator('meta[name="robots"][content="noindex"]')).toHaveCount(0)
})

// Responsive guard: small phone and tablet widths. Runs once (desktop project), resizing the window.
test('no sideways scrolling and no cut-off tab labels at 320 and 768 px', async ({ page, isMobile }) => {
  test.skip(isMobile, 'covered by the desktop project with explicit sizes')
  for (const width of [320, 768]) {
    await page.setViewportSize({ width, height: 900 })
    for (const hash of ['#/', '#/u/priya', '#/login', '#/app', '#/nothing']) {
      await page.goto(hash)
      if (hash === '#/u/priya') await page.getByRole('button', { name: /Intro call/ }).click()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow, `${hash} at ${width}px`).toBe(0)
      // Part-of-day tab labels must fit (truncation shows as scrollWidth > clientWidth).
      const cut = await page.getByRole('group', { name: 'Part of day' }).first().locator('button span.truncate')
        .evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent))
        .catch(() => [] as string[])
      expect(cut, `${hash} at ${width}px`).toEqual([])
    }
  }
})
