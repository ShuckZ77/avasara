import { expect, test } from '@playwright/test'

test('privacy and terms pages exist and are linked from the footer and sign-in', async ({ page }) => {
  await page.goto('#/')
  await page.getByRole('contentinfo').getByRole('link', { name: 'Privacy' }).click()
  await expect(page.getByRole('heading', { name: 'Privacy Policy', level: 1 })).toBeVisible()
  await expect(page.getByText(/Limited Use requirements/)).toBeVisible()
  await page.getByRole('contentinfo').getByRole('link', { name: 'Terms' }).click()
  await expect(page.getByRole('heading', { name: 'Terms of Use', level: 1 })).toBeVisible()
  await page.goto('#/login')
  await expect(page.getByRole('link', { name: 'Privacy Policy' })).toBeVisible()
})
