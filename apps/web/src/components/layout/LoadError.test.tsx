import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { expect, it } from 'vitest'
import { LoadError } from './LoadError'

it('offers "Help and status" only after a second failed try', () => {
  const Page = () => { const [n, setN] = useState(0); return <LoadError key={n} message="Can't reach Avasara." onRetry={() => setN(n + 1)} /> }
  render(<Page />)
  expect(screen.queryByRole('link')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(screen.getByRole('link', { name: 'Help and status' })).toBeInTheDocument()
})
