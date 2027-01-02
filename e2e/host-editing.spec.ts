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
  await page.getByLabel('From').fill(future)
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

test('a link to one meeting; an empty week leads to the next free time; My Home says what to do next', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await setUpHost(page, 'anita')
  // Nobody has booked: the one next step is to share. "Later" puts it away, also after a reload.
  const next = page.getByRole('region', { name: 'Next step' })
  await expect(next.getByRole('link', { name: 'Share on WhatsApp' })).toHaveAttribute('href', /^https:\/\/wa\.me\/\?text=/)
  await next.getByRole('button', { name: 'Later' }).click()
  await expect(next).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Your setup' })).toBeVisible()
  await expect(next).toHaveCount(0)
  await page.getByRole('link', { name: 'Open website and API' }).click()
  await expect(page).toHaveURL(/#\/app\/connect$/)

  const menu = page.getByRole('navigation', { name: 'Host menu' })
  await menu.getByRole('link', { name: 'Hours' }).click()
  await page.getByLabel('From').fill('2027-01-04')
  await page.getByLabel('To (optional)').fill('2027-01-08')
  await page.getByRole('button', { name: 'Add days off' }).click()
  await expect(page.getByRole('list', { name: 'Upcoming days off' }).getByRole('listitem')).toHaveText([/(4 to 8|Jan 4 to 8)/])

  await menu.getByRole('link', { name: 'Meetings' }).click()
  await page.getByRole('button', { name: 'New meeting type' }).click()
  await page.getByLabel('Name', { exact: true }).fill('Exam prep')
  await page.getByRole('button', { name: 'Add meeting type' }).click()
  await page.getByRole('button', { name: 'Copy link for Exam prep' }).click()
  await expect(page.getByText('Copied')).toBeVisible()
  const link = await page.evaluate(() => navigator.clipboard.readText())
  expect(link).toMatch(/#\/u\/anita\?meeting=exam-prep$/)

  await page.goto('about:blank')
  await page.goto(link)
  await expect(page.getByText('Exam prep').filter({ visible: true }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Find the next free time' }).click()
  await expect(page.getByText(/Monday,? .*11/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Pick a time' })).toBeFocused()
  await page.getByRole('group', { name: /times$/ }).getByRole('button').first().click()
  await expect(page.getByRole('button', { name: /^Continue/ })).toBeEnabled()
})

test('"Add the address" leads to the address field; a reload does not open the editor again', async ({ page }) => {
  await setUpHost(page, 'anita')
  // An in-person meeting from before addresses existed.
  await page.evaluate(async () => {
    const req = indexedDB.open('avasara')
    const db: IDBDatabase = await new Promise((res) => { req.onsuccess = () => res(req.result) })
    const table = db.transaction('event_types', 'readwrite').objectStore('event_types')
    const rows: object[] = await new Promise((res) => { const r = table.getAll(); r.onsuccess = () => res(r.result) })
    for (const r of rows) table.put({ ...r, meeting: 'In person' })
    await new Promise((res) => { table.transaction.oncomplete = res })
  })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Your link is ready' })).toHaveCount(0) // said once
  await page.getByRole('region', { name: 'Next step' }).getByRole('link', { name: 'Add the address' }).click()
  const address = page.getByLabel('Where do you meet?')
  await expect(address).toBeFocused()
  await expect(address).toBeInViewport()
  await address.fill('12 MG Road')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Saved')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Edit Intro call' })).toBeVisible()
  await expect(page.getByRole('form', { name: 'Edit meeting type' })).toHaveCount(0)
})

test('the meeting editor: closed rows open at a mistake, and changes are not lost by accident', async ({ page }) => {
  await setUpHost(page, 'anita')
  await page.getByRole('navigation', { name: 'Host menu' }).getByRole('link', { name: 'Meetings' }).click()
  await page.getByRole('button', { name: 'Edit Intro call' }).click()
  await expect(page.getByRole('heading', { name: 'Edit meeting type' })).toBeFocused()
  const rules = page.getByRole('button', { name: /^Booking rules/ })
  const most = page.getByLabel(/^Most per day/)
  await expect(rules).toContainText('2 hours notice, 60 days ahead')
  await rules.click()
  await most.fill('500')
  await rules.click()
  await expect(most).toBeHidden()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(most).toBeFocused() // the browser says what is wrong, right there
  await most.fill('3')

  await page.getByRole('button', { name: 'Don’t save' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Keep editing' }).click()
  await expect(most).toHaveValue('3')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Saved')).toBeVisible()
  await page.getByRole('button', { name: 'Edit Intro call' }).click()
  await page.getByRole('button', { name: 'Don’t save' }).click() // nothing changed: nothing asked
  await expect(page.getByRole('form')).toHaveCount(0)
})
