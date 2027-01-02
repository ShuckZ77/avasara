import { expect, it } from 'vitest'
import { bookingLine, leftLine, limitSummary, moveLine } from './change-limit'

const IST = 'Asia/Kolkata'
const at = (s: string) => new Date(s)
const NOW = at('2027-01-04T02:30:00Z') // Monday 8:00 AM in India
const near = (s: string) => new RegExp(s.replace(/ /g, '\\s'), 'i') // Intl may use a narrow space

it('before booking: the last moment, in the guest\'s zone', () => {
  const start = at('2027-01-06T04:30:00Z')
  expect(bookingLine(1440, start, NOW, IST)).toMatch(near('You can move or cancel until .*5.*, 10:00 AM'))
  expect(bookingLine(1440, start, NOW, 'America/New_York')).toMatch(near('11:30 PM')) // the evening before there
  expect(bookingLine(1440, at('2027-03-15T14:00:00Z'), NOW, 'America/New_York')).toMatch(near('14.*, 10:00 AM')) // after the clocks changed
})
it('inside the limit: 15 minutes, or until the start when that is sooner', () => {
  expect(bookingLine(1440, at('2027-01-04T06:00:00Z'), NOW, IST)).toBe('This is soon, so you can change it only for 15 minutes after booking.')
  expect(bookingLine(60, at('2027-01-04T03:40:00Z'), NOW, IST)).toMatch(/15 minutes/) // the limit itself is 10 minutes away
  expect(bookingLine(1440, at('2027-01-04T02:40:00Z'), NOW, IST)).toBe('This is very soon, so you can change it only until it starts.')
})
it('no limit, or none known: no line', () => {
  expect(bookingLine(0, at('2027-01-06T04:30:00Z'), NOW, IST)).toBeNull()
  expect(bookingLine(undefined, at('2027-01-06T04:30:00Z'), NOW, IST)).toBeNull()
})
it('on the private page: minutes in the last hour, else the moment', () => {
  const until = (min: number) => new Date(NOW.getTime() + min * 60_000)
  expect(leftLine(until(40), NOW.getTime(), IST)).toBe('You can move or cancel for 40 more minutes.')
  expect(leftLine(until(0.5), NOW.getTime(), IST)).toBe('You can move or cancel for 1 more minute.')
  expect(leftLine(until(60), NOW.getTime(), IST)).toMatch(near('until .*9:00 AM'))
  expect(leftLine(until(-300), NOW.getTime(), IST)).toMatch(/^You can move or cancel until/) // this clock is wrong: the server said it is open
})
it('before moving: what the limit will be for the new time', () => {
  expect(moveLine(1440, at('2027-01-06T04:30:00Z'), NOW, IST)).toMatch(near('^You can change the new time until .*10:00 AM'))
  expect(moveLine(1440, at('2027-01-04T06:00:00Z'), NOW, IST)).toBe('The new time is soon, so you may not be able to change it again here.')
  expect(moveLine(undefined, at('2027-01-06T04:30:00Z'), NOW, IST)).toBeNull()
})
it('the editor\'s summary', () => {
  expect([limitSummary(undefined), limitSummary(60), limitSummary(0)]).toEqual(['changes until 24 hours before', 'changes until 1 hour before', 'changes until it starts'])
})
