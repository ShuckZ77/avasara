import { expect, test } from '@playwright/test'

test('two tabs book the same time: one wins, the other is told; data is stored safely', async ({ context, isMobile }) => {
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

  // Production builds don't include the Database page (it would expose guests' details on shared devices).
  await a.goto('#/db')
  await expect(a.getByRole('heading', { name: 'This page does not exist' })).toBeVisible()

  // IndexedDB holds exactly one booking for that time, with only a hash of the guest's link token.
  const stored = await a.evaluate(async () => {
    const req = indexedDB.open('avasara')
    const db: IDBDatabase = await new Promise((res) => { req.onsuccess = () => res(req.result) })
    const all: Record<string, unknown>[] = await new Promise((res) => {
      const r = db.transaction('bookings').objectStore('bookings').getAll()
      r.onsuccess = () => res(r.result)
    })
    return all
  })
  expect(stored).toHaveLength(1)
  expect(stored[0].guest_email).toBe('rahul@example.com')
  expect(String(stored[0].manage_token_hash)).toMatch(/^[0-9a-f]{64}$/)
})
