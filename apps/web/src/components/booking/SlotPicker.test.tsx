import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SlotPicker } from './SlotPicker'

const IST = 'Asia/Kolkata'
// 4 Jan 2027 in Kolkata: 8 morning slots (09:00–12:30), 2 afternoon, 0 evening.
const at = (h: number, m = 0) => new Date(Date.UTC(2027, 0, 4, h, m) - 330 * 60_000)
const SLOTS = [at(9), at(9, 30), at(10), at(10, 30), at(11), at(11, 30), at(12 - 1, 45), at(11, 50), at(14), at(15)]
  .sort((a, b) => a.getTime() - b.getTime())

describe('SlotPicker', () => {
  it('groups by part of day with counts, and disables empty parts', () => {
    render(<SlotPicker slots={SLOTS} timeZone={IST} picked={null} onPick={() => {}} />)
    expect(screen.getByRole('button', { name: 'Morning 8' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Afternoon 2' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Evening 0' })).toBeDisabled()
  })

  it('shows 6 times, then "Show 2 more" reveals the rest', () => {
    render(<SlotPicker slots={SLOTS} timeZone={IST} picked={null} onPick={() => {}} />)
    const more = screen.getByRole('button', { name: /Show 2 more/ })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(more)
    expect(screen.getByRole('button', { name: /Show fewer/ })).toHaveAttribute('aria-expanded', 'true')
  })

  it('switching part shows that part and picking calls onPick', () => {
    const onPick = vi.fn()
    render(<SlotPicker slots={SLOTS} timeZone={IST} picked={null} onPick={onPick} />)
    fireEvent.click(screen.getByRole('button', { name: 'Afternoon 2' }))
    const group = screen.getByRole('group', { name: 'Afternoon times' })
    expect(group).toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: /2:00|14:00/ })[0])
    expect(onPick).toHaveBeenCalledWith(at(14))
  })

  it('a picked time in the hidden rows keeps them open', () => {
    render(<SlotPicker slots={SLOTS} timeZone={IST} picked={SLOTS[7]} onPick={() => {}} />)
    expect(screen.getByRole('button', { name: /Show fewer/ })).toHaveAttribute('aria-expanded', 'true')
  })

  it('empty day explains what to do', () => {
    render(<SlotPicker slots={[]} timeZone={IST} picked={null} onPick={() => {}} />)
    expect(screen.getByText(/Try another day/)).toBeInTheDocument()
  })
})
