import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { avaError } from '@/data/errors'
import { LocalStore } from '@/data/local-store'
import { YourData } from './YourData'

let store: LocalStore
const forgetDevice = vi.hoisted(() => vi.fn(async () => {}))
vi.mock('@/lib/push', () => ({ forgetDevice }))
vi.mock('@/data/store', () => ({ getStore: () => store }))

const weekly = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: '09:00', end: '18:00' }))
beforeEach(async () => {
  localStorage.clear()
  forgetDevice.mockClear()
  store = new LocalStore()
  await store.signIn()
  await store.completeSetup({ name: 'Anita Rao', handle: 'anita', timeZone: 'Asia/Kolkata', weekly, firstEvent: { title: 'Maths', durationMin: 30, meeting: 'Google Meet' } })
  render(<MemoryRouter initialEntries={['/app/profile']}><Routes><Route path="/app/profile" element={<YourData handle="anita" />} /><Route path="/" element={<p>Front page</p>} /><Route path="/app/bookings" element={<p>All bookings</p>} /></Routes></MemoryRouter>)
})
const open = async () => { fireEvent.click(screen.getByRole('button', { name: 'Delete my account' })); return screen.findByRole('dialog') }
const book = async () => {
  const from = new Date(Date.now() + 86_400_000)
  const [start] = await store.getFreeSlots({ handle: 'anita', eventSlug: 'maths', from, to: new Date(from.getTime() + 3 * 86_400_000) })
  await store.createBooking({ handle: 'anita', eventSlug: 'maths', start, guest: { name: 'Asha', email: 'asha@example.com' } })
}

it('deletes only after the link name is typed, then says so and leaves', async () => {
  await open()
  const go = screen.getByRole('button', { name: 'Delete for good' })
  expect(go).toBeDisabled()
  fireEvent.change(screen.getByLabelText(/Type your link name/), { target: { value: 'anit' } })
  expect(go).toBeDisabled()
  fireEvent.change(screen.getByLabelText(/Type your link name/), { target: { value: 'Anita ' } })
  fireEvent.click(go)
  await screen.findByRole('heading', { name: 'Your account is deleted' })
  expect(await store.currentHost()).toBeNull()
  expect(await store.getPublicHost('anita')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Go to the front page' }))
  await screen.findByText('Front page')
})

it('meetings that are not over: says how many, and leads to Bookings instead', async () => {
  await book()
  await open()
  expect(screen.getByText(/You have 1 meeting that is not over/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Delete for good' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Go to Bookings' }))
  await screen.findByText('All bookings')
})

it('a failure is shown in the box, and can be tried again', async () => {
  await open()
  const real = store.deleteMyAccount.bind(store)
  store.deleteMyAccount = vi.fn(async () => { throw avaError('AVA-9003') })
  fireEvent.change(screen.getByLabelText(/Type your link name/), { target: { value: 'anita' } })
  fireEvent.click(screen.getByRole('button', { name: 'Delete for good' }))
  expect((await screen.findByRole('alert')).textContent).toMatch(/Can't reach Avasara/)
  expect(forgetDevice).not.toHaveBeenCalled() // alerts stay while the account does
  store.deleteMyAccount = real
  fireEvent.click(screen.getByRole('button', { name: 'Delete for good' }))
  await screen.findByRole('heading', { name: 'Your account is deleted' })
  expect(forgetDevice).toHaveBeenCalledOnce() // and this browser shows no more alerts
})

it('closed by the browser while deleting (repeated Escape): opens again and shows the result', async () => {
  const box = await open() as HTMLDialogElement
  let finish = (_: { googleRevoked: boolean }) => {}
  store.deleteMyAccount = () => new Promise((r) => { finish = r })
  fireEvent.change(screen.getByLabelText(/Type your link name/), { target: { value: 'anita' } })
  fireEvent.click(screen.getByRole('button', { name: 'Delete for good' }))
  box.close()
  fireEvent(box, new Event('close'))
  expect(box.open).toBe(true)
  finish({ googleRevoked: true })
  await screen.findByRole('heading', { name: 'Your account is deleted' })
  box.close()
  fireEvent(box, new Event('close'))
  await screen.findByText('Front page')
})

it('Google did not confirm: the host learns where to remove Avasara', async () => {
  store.deleteMyAccount = async () => ({ googleRevoked: false })
  await open()
  fireEvent.change(screen.getByLabelText(/Type your link name/), { target: { value: 'anita' } })
  fireEvent.click(screen.getByRole('button', { name: 'Delete for good' }))
  expect(await screen.findByRole('link', { name: 'Google Account' })).toHaveAttribute('href', 'https://myaccount.google.com/connections')
})

it('downloads one file with everything, and a failed download says so', async () => {
  await book()
  let blob: Blob | undefined
  URL.createObjectURL = (b) => { blob = b as Blob; return 'blob:x' }
  URL.revokeObjectURL = () => {}
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { expect(this.download).toMatch(/^avasara-my-data-\d{4}-\d\d-\d\d\.json$/) })
  fireEvent.click(screen.getByRole('button', { name: 'Download my data' }))
  await screen.findByText(/Downloaded/)
  expect(click).toHaveBeenCalledTimes(1)
  expect(blob!.type).toBe('application/json')
  store.exportMyData = async () => { throw avaError('AVA-9003') }
  fireEvent.click(screen.getByRole('button', { name: 'Download my data' }))
  await waitFor(() => expect(screen.getByText(/Can't reach Avasara/)).toBeInTheDocument())
  expect(click).toHaveBeenCalledTimes(1)
  click.mockRestore()
})
