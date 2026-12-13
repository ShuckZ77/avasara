import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DemoCard } from './DemoCard'

describe('DemoCard', () => {
  it('confirm is disabled until a time is picked', () => {
    render(<DemoCard />)
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled()
  })

  it('books a picked time and can start again', () => {
    render(<DemoCard />)
    fireEvent.click(screen.getByRole('button', { name: /Wed/ }))
    fireEvent.click(screen.getByRole('button', { name: '11:30' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Wed 16 Dec · 11:30' }))
    expect(screen.getByRole('heading', { name: "You're booked" })).toBeInTheDocument()
    expect(screen.getByText(/Wed 16 Dec · 11:30 with Priya Sharma/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.queryByRole('heading', { name: "You're booked" })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled()
  })

  it('changing the day clears the picked time', () => {
    render(<DemoCard />)
    fireEvent.click(screen.getByRole('button', { name: '10:30' }))
    fireEvent.click(screen.getByRole('button', { name: /Thu/ }))
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled()
  })
})
