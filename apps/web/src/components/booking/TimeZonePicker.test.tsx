import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TimeZonePicker } from './TimeZonePicker'

const open = (value: string) => render(<TimeZonePicker open onOpenChange={() => {}} value={value} onChange={() => {}} />)
const search = (q: string) => fireEvent.change(screen.getByLabelText('Search time zones'), { target: { value: q } })
const cities = () => screen.queryAllByRole('option').map((o) => o.querySelector('span span')!.textContent)

afterEach(() => vi.restoreAllMocks())

describe('time zone search', () => {
  it.each([
    ['Mumbai', 'Kolkata'], ['Dubai', 'Dubai'], ['New York', 'New York'], // the three in the placeholder
    ['delhi', 'Kolkata'], ['Bengaluru', 'Kolkata'], ['kolkata', 'Kolkata'], ['Calcutta', 'Kolkata'], ['India', 'Kolkata'], ['IST', 'Kolkata'],
    ['San Francisco', 'Los Angeles'], ['boston', 'New York'],
  ])('%s finds %s first', (typed, city) => {
    open('Europe/Paris')
    search(typed)
    expect(cities()[0]).toBe(city)
  })

  it('with nothing typed: the current zone, then the usual ones', () => {
    open('Europe/Paris')
    expect(cities().slice(0, 6)).toEqual(['Paris', 'Kolkata', 'Dubai', 'Singapore', 'London', 'New York'])
  })

  it.each(['Asia/Calcutta', 'Asia/Kolkata'])('India shows once and ticked, whichever name the browser uses (%s)', (name) => {
    vi.spyOn(Intl, 'supportedValuesOf').mockReturnValue(['Asia/Calcutta', 'Asia/Kolkata', 'Asia/Dubai'])
    open(name)
    expect(cities().filter((c) => c === 'Kolkata')).toHaveLength(1)
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent('Kolkata')
  })
})
