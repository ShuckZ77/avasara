import { expect, it } from 'vitest'
import { daysBetween, runLabel, runsOf } from './days-off'

it('all days from one date to another, both included', () => {
  expect(daysBetween('2027-02-27', '2027-03-02')).toEqual(['2027-02-27', '2027-02-28', '2027-03-01', '2027-03-02'])
  expect(daysBetween('2027-01-04', '2027-01-04')).toEqual(['2027-01-04'])
  expect(daysBetween('2027-01-05', '2027-01-04')).toEqual([])
  expect(daysBetween('2027-01-04', '9999-01-01')).toHaveLength(367) // stops just past what can be saved
})

it('days next to each other are one run', () => {
  expect(runsOf(['2027-01-31', '2027-01-04', '2027-02-01', '2027-01-06'])).toEqual([
    { from: '2027-01-04', to: '2027-01-04' }, { from: '2027-01-06', to: '2027-01-06' }, { from: '2027-01-31', to: '2027-02-01' },
  ])
  expect(runsOf([])).toEqual([])
})

it('names a run in few words, in the order of the language', () => {
  const at = (from: string, to: string, locale = 'en-IN', month: 'short' | 'long' = 'short') => runLabel({ from, to }, '2027', month, locale)
  expect(at('2027-01-04', '2027-01-09')).toBe('4 to 9 Jan')
  expect(at('2027-01-04', '2027-01-09', 'en-IN', 'long')).toBe('4 to 9 January')
  expect(at('2027-01-04', '2027-01-04')).toBe('4 Jan')
  expect(at('2027-01-30', '2027-02-02')).toBe('30 Jan to 2 Feb')
  expect(at('2027-12-30', '2028-01-02')).toBe('30 Dec to 2 Jan 2028')
  expect(at('2028-01-04', '2028-01-09')).toBe('4 to 9 Jan 2028')
  expect(at('2027-01-04', '2027-01-09', 'en-US')).toBe('Jan 4 to 9')
  expect(at('2028-01-04', '2028-01-09', 'en-US')).toBe('Jan 4, 2028 to Jan 9, 2028')
})
