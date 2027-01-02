import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { Address } from './Place'

afterEach(cleanup)

it('an address opens in Maps, with special characters kept safe', () => {
  render(<Address text="12 MG Road & 3rd, Pune" />)
  expect(screen.getByRole('link', { name: 'Open in Maps' }).getAttribute('href')).toBe('https://www.google.com/maps/search/?api=1&query=12%20MG%20Road%20%26%203rd%2C%20Pune')
})

it('"I come to you" is not a place on a map', () => {
  render(<Address text="I come to you" />)
  expect(screen.getByText('I come to you')).toBeTruthy()
  expect(screen.queryByRole('link')).toBeNull()
})
