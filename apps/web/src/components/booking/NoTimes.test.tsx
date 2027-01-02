import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { AvasaraError } from '@core/model.ts'
import { NoTimes } from './NoTimes'

const show = (look: (week: number) => Promise<number>, o: { week?: number; windowDays?: number } = {}) => {
  const onFound = vi.fn()
  render(<NoTimes week={o.week ?? 0} windowDays={o.windowDays} today="2027-01-04" host="Anita Rao" look={look} onFound={onFound} />)
  return onFound
}
const press = () => fireEvent.click(screen.getByRole('button', { name: 'Find the next free time' }))

it('looks only after a tap, week by week, and opens the first week with a free time', async () => {
  const look = vi.fn(async (week: number) => (week === 3 ? 2 : 0))
  const onFound = show(look)
  expect(look).not.toHaveBeenCalled()
  press()
  expect(screen.getByRole('button', { name: 'Looking…' })).toHaveAttribute('aria-disabled', 'true') // keeps the focus
  fireEvent.click(screen.getByRole('button', { name: 'Looking…' }))
  await vi.waitFor(() => expect(onFound).toHaveBeenCalledWith(3))
  expect(look.mock.calls.flat()).toEqual([1, 2, 3])
})

it('stops at the window, and says until when it looked', async () => {
  const look = vi.fn(async () => 0)
  const onFound = show(look, { windowDays: 58 })
  press()
  const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date('2027-03-03'))
  await waitFor(() => expect(screen.getByText(`No free times up to ${day}. Contact Anita.`)).toHaveFocus())
  expect(look).toHaveBeenCalledTimes(8)
  expect(onFound).not.toHaveBeenCalled()
  expect(screen.queryByRole('button')).toBeNull()
})

it('stops after 12 weeks, however long the window is', async () => {
  const look = vi.fn(async () => 0)
  show(look, { windowDays: 365 })
  press()
  expect(await screen.findByText('No free times in the next 12 weeks. Contact Anita.')).toBeInTheDocument()
  expect(look).toHaveBeenCalledTimes(12)
})

it('says so when it could not look, and can be tried again', async () => {
  show(vi.fn().mockRejectedValue(new AvasaraError('AVA-9003', "Can't reach Avasara. Check your connection and try again.")))
  press()
  expect(await screen.findByRole('alert')).toHaveTextContent("Can't reach Avasara.")
  expect(screen.getByRole('button', { name: 'Find the next free time' })).toBeEnabled()
})

it('from a later week it also looks at the weeks before, so it never hides a free one', async () => {
  const look = vi.fn(async (week: number) => (week === 0 ? 1 : 0))
  const onFound = show(look, { week: 1, windowDays: 30 })
  press()
  await vi.waitFor(() => expect(onFound).toHaveBeenCalledWith(0))
  expect(look.mock.calls.flat()).toEqual([2, 3, 4, 0])
})

it('says "up to" a day only when every week before it was looked at', async () => {
  show(vi.fn(async () => 0), { week: 20, windowDays: 170 })
  press()
  expect(await screen.findByText('No free times in the next 12 weeks. Contact Anita.')).toBeInTheDocument()
})
