import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import type { HostBooking } from '@/data/store'
import { FromGuest } from './FromGuest'

const booking = (o: Partial<HostBooking>) => ({ id: 'b', guestName: 'Rahul Verma', ...o }) as HostBooking
const answers = ['One', 'Two', 'Three', 'Four', 'Five'].map((q, i) => ({ q, a: i ? `answer ${q}` : '<img src=x>' }))

it('nothing to show without notes or answers, also before answers existed', () => {
  expect(render(<FromGuest b={booking({})} />).container).toBeEmptyDOMElement()
})

it('two answers, then all of them, before the notes; as text', () => {
  const { container } = render(<FromGuest b={booking({ answers, notes: 'See you' })} />)
  expect(screen.getAllByRole('term').map((t) => t.textContent)).toEqual(['One', 'Two'])
  expect(container.querySelector('img')).toBeNull()
  expect(container.textContent).toMatch(/<img src=x>.*See you/)
  fireEvent.click(screen.getByRole('button', { name: 'Show all 5 answers from Rahul Verma' }))
  expect(screen.getAllByRole('term')).toHaveLength(5)
  fireEvent.click(screen.getByRole('button', { name: 'Show fewer answers from Rahul Verma' }))
  expect(screen.getAllByRole('term')).toHaveLength(2)
})

it('one or two short answers need no button; a long one does', () => {
  // Nothing may be cut off without a button to read the rest: 200 letters can need more than 4 lines on a phone.
  const short = render(<FromGuest b={booking({ answers: [answers[1], { q: 'Topic', a: 'w'.repeat(200) }] })} />)
  expect(short.container.querySelector('.line-clamp-4')).toBeNull()
  expect(screen.queryByRole('button')).toBeNull()
  render(<FromGuest b={booking({ answers: [{ q: 'X', a: 'word '.repeat(100) }] })} />)
  expect(screen.getByRole('button', { name: 'Show all of the answer from Rahul Verma' })).toBeInTheDocument()
})
