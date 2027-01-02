import { expect, it } from 'vitest'
import type { HostBooking } from '@/data/store'
import type { HostAccount } from '@core/model.ts'
import { myDataFile } from './my-data'

const host: HostAccount = {
  profile: { id: 'u1', handle: 'anita', name: 'Anita Rao', headline: 'Maths tutor', timeZone: 'Asia/Kolkata', place: 'Pune', role: 'host' },
  eventTypes: [{ id: 'e1', hostId: 'u1', slug: 'intro', title: 'Intro call', meeting: 'Online link', joinLink: 'https://zoom.us/j/1', durationMin: 30, minNoticeMin: 120, windowDays: 60, active: true }],
  availability: { hostId: 'u1', weekly: [{ weekday: 1, start: '10:00', end: '13:00' }], overrides: [{ date: '2027-01-26', ranges: [] }] },
  setupComplete: true,
}
const booking: HostBooking = {
  id: 'b1', eventTitle: 'Intro call', durationMin: 30, meeting: 'Online link', guestName: 'Rahul Verma', guestEmail: 'rahul@example.com', guestPhone: '+91 98765 43210', notes: 'Algebra',
  start: new Date('2027-01-04T05:00:00Z'), end: new Date('2027-01-04T05:30:00Z'), status: 'confirmed', createdAt: new Date('2027-01-02T00:00:00Z'), hostNote: 'Bring the report',
}

it('one readable file: profile, hours, meeting types, and bookings with notes', () => {
  const text = myDataFile({ host, bookings: [booking] }, new Date('2027-01-05T00:00:00Z'))
  expect(text).toContain('\n  "profile": {') // a person can read it
  const f = JSON.parse(text)
  expect(Object.keys(f)).toEqual(['about', 'savedAt', 'profile', 'hours', 'meetingTypes', 'bookings'])
  expect(f.profile).toMatchObject({ name: 'Anita Rao', linkName: 'anita', headline: 'Maths tutor', place: 'Pune', timeZone: 'Asia/Kolkata' })
  expect(f.hours).toEqual({ weekly: [{ day: 'Monday', start: '10:00', end: '13:00' }], otherDays: [{ date: '2027-01-26', ranges: [] }] })
  expect(f.meetingTypes).toMatchObject([{ title: 'Intro call', joinLink: 'https://zoom.us/j/1' }])
  expect(f.bookings).toMatchObject([{ when: 'Monday 2027-01-04, 10:30 to 11:00', start: '2027-01-04T05:00:00.000Z', guestName: 'Rahul Verma', notes: 'Algebra', hostNote: 'Bring the report' }])
  expect(text).not.toMatch(/token|hash|hostId/i)
})
