import { expect, test } from '@playwright/test'

test('two tabs book the same time: one wins, the other is told; the Database page shows it', async ({ context, isMobile }) => {
  test.skip(isMobile, 'one run is enough; desktop only')
  const a = await context.newPage()
  const b = await context.newPage()
  for (const p of [a, b]) {
    await p.goto('#/u/priya')
    await p.getByRole('button', { name: /Intro call/ }).click()
  }
  // Both guests pick the same first time and fill their details.
  for (const [p, name] of [[a, 'Rahul Verma'], [b, 'Asha Iyer']] as const) {
    await p.getByRole('group', { name: /times$/ }).getByRole('button').first().click()
    await p.getByRole('button', { name: /^Continue/ }).click()
    await p.getByLabel('Name').fill(name)
    await p.getByLabel('Email').fill(`${name.split(' ')[0].toLowerCase()}@example.com`)
  }
  await a.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(a.getByRole('heading', { name: "You're booked" })).toBeVisible()
  await b.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(b.getByRole('alert')).toContainText('Someone just took that time')

  // The Database page lists exactly one booking for that time, with a hashed token.
  await a.goto('#/db')
  await expect(a.getByText('IndexedDB (Dexie)')).toBeVisible()
  await a.getByRole('button', { name: /^bookings/ }).click()
  const rows = a.locator('tbody tr')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('rahul@example.com')
  await expect(rows.first()).toContainText('confirmed')
  const stored = await a.evaluate(async () => {
    const req = indexedDB.open('avasara')
    const db: IDBDatabase = await new Promise((res) => { req.onsuccess = () => res(req.result) })
    const all: Record<string, unknown>[] = await new Promise((res) => {
      const r = db.transaction('bookings').objectStore('bookings').getAll()
      r.onsuccess = () => res(r.result)
    })
    return all[0]
  })
  expect(String(stored.manage_token_hash)).toMatch(/^[0-9a-f]{64}$/)
})
