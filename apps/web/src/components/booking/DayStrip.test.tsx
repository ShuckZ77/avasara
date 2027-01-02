import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { DayStrip } from './DayStrip'

it("today's dot sits on the day button, outside the text that gets cut off", () => {
  const day = { date: '2027-01-04', label: 'Mon', dayNum: 4, long: 'Monday 4 January', count: 2 }
  render(<DayStrip days={[{ ...day, isToday: true }, { ...day, date: '2027-01-05', label: 'Tue', dayNum: 5 }]} active={0} onSelect={() => {}} />)
  const [today, other] = screen.getAllByRole('button')
  const dot = today.querySelector('.bg-gold')!
  expect(dot.parentElement).toBe(today)
  expect(today).toHaveTextContent('Today') // from 640 px up
  expect(other.querySelector('.bg-gold')).toBeNull()
  expect(other).not.toHaveTextContent('Today')
})
