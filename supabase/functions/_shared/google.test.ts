import { describe, expect, it } from 'vitest'
import { accessToken, appSecretOk, busy, cancelEvent, checkable, createCalendar, createEvent, eventIdFor, exchangeCode, GoogleNotFound, GoogleRevoked, GoogleSetup, moveEvent, otherCalendars, withLimit } from './google.ts'

function fakeGoogle(reply: (url: URL, init: RequestInit) => { status?: number; body?: unknown }) {
  const calls: { url: URL; method: string; body: string; headers: Headers }[] = []
  const fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input)); const r = reply(url, init)
    calls.push({ url, method: init.method ?? 'GET', body: String(init.body ?? ''), headers: new Headers(init.headers) })
    return new Response(r.body === undefined ? null : JSON.stringify(r.body), { status: r.status ?? 200, headers: { 'Content-Type': 'application/json' } })
  }) as typeof globalThis.fetch
  return { g: { clientId: 'cid', clientSecret: 'secret', fetch }, calls }
}
const idToken = (o: object) => `x.${btoa(JSON.stringify(o)).replace(/=+$/, '')}.y`

describe('Google client', () => {
  it('exchanges the popup code (redirect_uri postmessage) and reads scopes and email', async () => {
    const { g, calls } = fakeGoogle(() => ({ body: { access_token: 'at', refresh_token: 'rt', scope: 'openid https://www.googleapis.com/auth/calendar.freebusy', id_token: idToken({ email: 'anita@gmail.com' }) } }))
    const t = await exchangeCode(g, 'code-1')
    expect(t).toEqual({ accessToken: 'at', refreshToken: 'rt', scopes: ['openid', 'https://www.googleapis.com/auth/calendar.freebusy'], email: 'anita@gmail.com' })
    const sent = new URLSearchParams(calls[0].body)
    expect(Object.fromEntries(sent)).toMatchObject({ code: 'code-1', redirect_uri: 'postmessage', grant_type: 'authorization_code', client_id: 'cid' })
  })
  it('a removed grant (invalid_grant) becomes GoogleRevoked, so the host is asked to reconnect', async () => {
    const { g } = fakeGoogle(() => ({ status: 400, body: { error: 'invalid_grant' } }))
    await expect(accessToken(g, 'rt')).rejects.toBeInstanceOf(GoogleRevoked)
  })
  it('our own secret being wrong (invalid_client) is not "the host removed access"', async () => {
    const wrong = fakeGoogle(() => ({ status: 401, body: { error: 'invalid_client' } }))
    const e = await accessToken(wrong.g, 'rt').catch((x) => x)
    expect(e).toBeInstanceOf(GoogleSetup)
    expect(e).not.toBeInstanceOf(GoogleRevoked)
    expect(await appSecretOk(wrong.g)).toBe(false)
    expect(await appSecretOk(fakeGoogle(() => ({ status: 400, body: { error: 'invalid_grant' } })).g)).toBe(true) // the secret passed, the made-up token did not
    expect(await appSecretOk(fakeGoogle(() => ({ status: 503 })).g)).toBeUndefined() // Google's trouble says nothing about ours
  })
  it('our client ID changed (unauthorized_client): the host has to reconnect', async () => {
    const { g } = fakeGoogle(() => ({ status: 401, body: { error: 'unauthorized_client' } }))
    await expect(accessToken(g, 'rt')).rejects.toBeInstanceOf(GoogleRevoked)
  })
  it('a 401 on a calendar call still means: this access is gone', async () => {
    const { g } = fakeGoogle(() => ({ status: 401, body: { error: { message: 'Invalid Credentials' } } }))
    await expect(moveEvent(g, 'at', 'evt1', new Date(), new Date())).rejects.toBeInstanceOf(GoogleRevoked)
  })
  it('free/busy: primary calendar, times only', async () => {
    const { g, calls } = fakeGoogle(() => ({ body: { calendars: { primary: { busy: [{ start: '2027-01-04T05:00:00Z', end: '2027-01-04T06:00:00Z' }] } } } }))
    const b = await busy(g, 'at', new Date('2027-01-04T00:00:00Z'), new Date('2027-01-05T00:00:00Z'))
    expect(b).toEqual([{ start: new Date('2027-01-04T05:00:00Z'), end: new Date('2027-01-04T06:00:00Z') }])
    expect(JSON.parse(calls[0].body)).toMatchObject({ items: [{ id: 'primary' }] })
    expect(calls[0].headers.get('Authorization')).toBe('Bearer at')
  })
  it('free/busy: a chosen calendar counts too; one that is gone is skipped, and the rest still answer', async () => {
    const { g, calls } = fakeGoogle(() => ({ body: { calendars: { primary: { busy: [] }, 'mum@gmail.com': { busy: [{ start: '2027-01-04T05:00:00Z', end: '2027-01-04T06:00:00Z' }] }, 'old@x.io': { errors: [{ reason: 'notFound' }] } } } }))
    const b = await busy(g, 'at', new Date('2027-01-04T00:00:00Z'), new Date('2027-01-05T00:00:00Z'), ['mum@gmail.com', 'old@x.io', 'mum@gmail.com'])
    expect(b).toHaveLength(1)
    expect(JSON.parse(calls[0].body).items).toEqual([{ id: 'primary' }, { id: 'mum@gmail.com' }, { id: 'old@x.io' }])
  })
  it('the list to choose from: own calendars first, the host\'s names for them, no main one and no holidays', async () => {
    const { g, calls } = fakeGoogle(() => ({ body: { items: [
      { id: 'a@gmail.com', summary: 'Anita', primary: true, accessRole: 'owner' },
      { id: 'mum@gmail.com', summary: 'mum@gmail.com', summaryOverride: 'Mum', accessRole: 'freeBusyReader' },
      { id: 'en.indian#holiday@group.v.calendar.google.com', summary: 'Holidays in India', accessRole: 'reader' },
      { id: 'fam@group.calendar.google.com', summary: 'Family', accessRole: 'owner' }] } }))
    expect(await otherCalendars(g, 'at')).toEqual([{ id: 'fam@group.calendar.google.com', name: 'Family', own: true }, { id: 'mum@gmail.com', name: 'Mum', own: false }])
    expect(calls[0].url.searchParams.get('showHidden')).toBe('true')
    expect(calls[0].url.searchParams.get('fields')).not.toMatch(/description|location/)
    expect(await otherCalendars(fakeGoogle(() => ({ body: {} })).g, 'at')).toEqual([])
  })
  it('only "not found" rules a calendar out; more than 50 are asked about in parts', async () => {
    const { g, calls } = fakeGoogle(() => ({ body: { calendars: { a: { errors: [{ reason: 'notFound' }] }, b: { errors: [{ reason: 'internalError' }] } } } }))
    expect([...await checkable(g, 'at', ['a', 'b', 'c'])]).toEqual(['b', 'c'])
    expect((await checkable(g, 'at', Array.from({ length: 120 }, (_, i) => `c${i}`))).size).toBe(120)
    expect(calls.slice(1).map((c) => JSON.parse(c.body).items.length).sort()).toEqual([20, 50, 50])
    expect((await checkable(g, 'at', [])).size).toBe(0)
  })
  it('creates an event with a Meet link and invites the guest; move and cancel tell the guest too', async () => {
    const { g, calls } = fakeGoogle((url, init) => (init.method === 'POST'
      ? { body: { id: 'evt1', conferenceData: { entryPoints: [{ entryPointType: 'video', uri: 'https://meet.google.com/abc-defg-hij' }] } } }
      : init.method === 'DELETE' ? { status: 410 } : { body: {} }))
    const e = await createEvent(g, 'at', { bookingId: 'b1', summary: 'Intro call', description: 'd', start: new Date('2027-01-04T05:00:00Z'), end: new Date('2027-01-04T05:30:00Z'), guestEmail: 'r@x.io', guestName: 'Rahul', meet: true })
    expect(e).toEqual({ id: 'evt1', meetUrl: 'https://meet.google.com/abc-defg-hij' })
    expect(calls[0].url.searchParams.get('conferenceDataVersion')).toBe('1')
    expect(calls[0].url.searchParams.get('sendUpdates')).toBe('all')
    expect(JSON.parse(calls[0].body)).toMatchObject({ attendees: [{ email: 'r@x.io' }], id: 'b1', conferenceData: { createRequest: { conferenceSolutionKey: { type: 'hangoutsMeet' } } } })
    // Google emails no one who made the event: a reminder email an hour before is the host's alert, plus a phone pop-up.
    expect(JSON.parse(calls[0].body).reminders).toEqual({ useDefault: false, overrides: [{ method: 'email', minutes: 60 }, { method: 'popup', minutes: 10 }] })
    await moveEvent(g, 'at', 'evt1', new Date('2027-01-04T06:00:00Z'), new Date('2027-01-04T06:30:00Z'))
    expect(calls[1]).toMatchObject({ method: 'PATCH' })
    expect(await cancelEvent(g, 'at', 'evt1')).toBe('gone') // already deleted (410) is not an error
    expect(await cancelEvent({ ...g, fetch: async () => new Response('{}', { status: 404 }) }, 'at', 'evt1')).toBe('unseen') // maybe another account's
    expect(calls[2].url.searchParams.get('sendUpdates')).toBe('all')
  })
  it('a phone call or in-person meeting gets no Meet link', async () => {
    const { g, calls } = fakeGoogle(() => ({ body: { id: 'evt2' } }))
    const e = await createEvent(g, 'at', { bookingId: 'b2', summary: 'Call', description: '', start: new Date('2027-01-04T05:00:00Z'), end: new Date('2027-01-04T05:30:00Z'), guestEmail: 'r@x.io', guestName: 'Rahul', meet: false })
    expect(e).toEqual({ id: 'evt2', meetUrl: null })
    expect(JSON.parse(calls[0].body)).not.toHaveProperty('conferenceData')
  })

  it('Avasara calendar: made once, busy from both calendars, events on it with the host invited, and a deleted calendar is noticed', async () => {
    const CAL = 'abc123@group.calendar.google.com'
    const { g, calls } = fakeGoogle((url, init) => {
      if (url.pathname === '/calendar/v3/calendars' && init.method === 'POST') return { body: { id: CAL } }
      if (url.pathname.endsWith('/freeBusy')) return { body: { calendars: { primary: { busy: [{ start: '2027-01-04T05:00:00Z', end: '2027-01-04T06:00:00Z' }] }, [CAL]: { busy: [{ start: '2027-01-04T08:00:00Z', end: '2027-01-04T08:30:00Z' }] } } } }
      if (url.pathname.includes('gone%40group')) return { status: 404, body: { error: { message: 'Not Found' } } }
      return init.method === 'DELETE' ? { status: 204 } : { body: { id: 'evt9' } }
    })
    expect(await createCalendar(g, 'at', 'Asia/Kolkata')).toBe(CAL)
    expect(JSON.parse(calls[0].body)).toMatchObject({ summary: 'Avasara', timeZone: 'Asia/Kolkata' })
    const b = await busy(g, 'at', new Date('2027-01-04T00:00:00Z'), new Date('2027-01-05T00:00:00Z'), [CAL])
    expect(b).toHaveLength(2)
    expect(JSON.parse(calls[1].body).items).toEqual([{ id: 'primary' }, { id: CAL }])
    const e = await createEvent(g, 'at', { bookingId: 'b2', summary: 'Intro', description: 'd', start: new Date('2027-01-04T05:00:00Z'), end: new Date('2027-01-04T05:30:00Z'), guestEmail: 'r@x.io', guestName: 'Rahul', meet: false, hostEmail: 'host@gmail.com' }, CAL)
    expect(e.id).toBe('evt9')
    expect(calls[2].url.pathname).toBe(`/calendar/v3/calendars/${encodeURIComponent(CAL)}/events`)
    expect(JSON.parse(calls[2].body).attendees).toEqual([{ email: 'r@x.io', displayName: 'Rahul' }, { email: 'host@gmail.com' }])
    // The invitation copy on the main calendar brings the usual pop-up, so here only the email.
    expect(JSON.parse(calls[2].body).reminders).toEqual({ useDefault: false, overrides: [{ method: 'email', minutes: 60 }] })
    await moveEvent(g, 'at', 'evt9', new Date('2027-01-04T06:00:00Z'), new Date('2027-01-04T06:30:00Z'), CAL)
    await cancelEvent(g, 'at', 'evt9', CAL)
    expect(calls.slice(3).map((c) => [c.method, c.url.pathname])).toEqual([['PATCH', `/calendar/v3/calendars/${encodeURIComponent(CAL)}/events/evt9`], ['DELETE', `/calendar/v3/calendars/${encodeURIComponent(CAL)}/events/evt9`]])
    await expect(createEvent(g, 'at', { bookingId: 'b3', summary: 'x', description: '', start: new Date(), end: new Date(), guestEmail: 'r@x.io', guestName: 'R', meet: false }, 'gone@group.calendar.google.com')).rejects.toBeInstanceOf(GoogleNotFound)
  })
  it('the host is not added twice when they book themselves', async () => {
    const { g, calls } = fakeGoogle(() => ({ body: { id: 'e1' } }))
    await createEvent(g, 'at', { bookingId: 'b4', summary: 'x', description: '', start: new Date(), end: new Date(), guestEmail: 'Host@gmail.com', guestName: 'H', meet: false, hostEmail: 'host@gmail.com' }, 'c1234@group.calendar.google.com')
    expect(JSON.parse(calls[0].body).attendees).toHaveLength(1)
  })
})

describe('trying again never makes a second event', () => {
  const ID = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d', HEX = ID.replaceAll('-', '')
  const start = new Date('2027-01-04T05:00:00Z'), end = new Date('2027-01-04T05:30:00Z')
  const e = { bookingId: ID, summary: 'Intro', description: 'd', start, end, guestEmail: 'r@x.io', guestName: 'Rahul', meet: true }
  const MEET = 'https://meet.google.com/abc-defg-hij'
  /** A small Google calendar: knows its events, answers 409 for an id it has seen, keeps deleted ones as "cancelled". */
  function calendar(events: Record<string, { status: string; start: string; end?: string }>) {
    return fakeGoogle((url, init) => {
      const id = url.pathname.split('/events/')[1]
      const body = init.body ? JSON.parse(String(init.body)) : {}
      if (init.method === 'POST') {
        if (events[body.id]) return { status: 409, body: { error: { message: 'The requested identifier already exists.' } } }
        events[body.id] = { status: 'confirmed', start: body.start.dateTime, end: body.end.dateTime }
        return { body: { id: body.id, hangoutLink: MEET } }
      }
      if (!events[id]) return { status: 404, body: { error: { message: 'Not Found' } } }
      if (init.method === 'PATCH') Object.assign(events[id], { start: body.start.dateTime, end: body.end.dateTime })
      return { body: { id, status: events[id].status, start: { dateTime: events[id].start }, end: { dateTime: events[id].end ?? end.toISOString() }, hangoutLink: MEET } }
    })
  }
  it("the event's id comes from the booking, in Google's allowed characters", () => {
    expect(eventIdFor(ID)).toBe(HEX)
    for (const n of [0, 1, 4]) expect(eventIdFor(ID, n)).toMatch(/^[a-v0-9]{5,1024}$/)
  })
  it('already there from a try that timed out: that is success, with its Meet link', async () => {
    const { g, calls } = calendar({ [HEX]: { status: 'confirmed', start: '2027-01-04T10:30:00+05:30' } })
    expect(await createEvent(g, 'at', e)).toEqual({ id: HEX, meetUrl: MEET })
    expect(calls.map((c) => c.method)).toEqual(['POST', 'GET'])
  })
  it('already there at the old time (the booking moved meanwhile): moved', async () => {
    const events = { [HEX]: { status: 'confirmed', start: '2027-01-04T08:00:00Z' } }
    await createEvent(calendar(events).g, 'at', e)
    expect(events[HEX].start).toBe(start.toISOString())
    const longer = { [HEX]: { status: 'confirmed', start: start.toISOString(), end: '2027-01-04T06:00:00Z' } }
    await createEvent(calendar(longer).g, 'at', e)
    expect(longer[HEX].end).toBe(end.toISOString()) // the meeting's length was changed
  })
  it('the host deleted it: a new event with the next id, and a fresh Meet request', async () => {
    const { g, calls } = calendar({ [HEX]: { status: 'cancelled', start: start.toISOString() } })
    const made = await createEvent(g, 'at', e)
    expect(made).toEqual({ id: eventIdFor(ID, 1), meetUrl: MEET })
    const meet = calls.filter((c) => c.method === 'POST').map((c) => JSON.parse(c.body).conferenceData.createRequest.requestId)
    expect(new Set(meet).size).toBe(2) // Google ignores a repeated requestId, and the event would have no link
  })
  it('moving a deleted event is "not found", whether Google answers 404, 410 or a cancelled event', async () => {
    for (const r of [{ status: 404 }, { status: 410 }, { body: { id: 'evt1', status: 'cancelled' } }]) {
      await expect(moveEvent(fakeGoogle(() => r).g, 'at', 'evt1', start, end)).rejects.toBeInstanceOf(GoogleNotFound)
    }
  })
})

describe('time limit on Google', () => {
  const never = ((_u: RequestInfo | URL, init?: RequestInit) => new Promise((_ok, no) => { init?.signal?.addEventListener('abort', () => no(init.signal!.reason)) })) as typeof fetch
  it('a call that hangs is given up', async () => {
    await expect(withLimit(never, 10)('https://www.googleapis.com/calendar/v3/freeBusy')).rejects.toMatchObject({ name: 'TimeoutError' })
  })
  it('making a calendar or syncing a sheet gets longer: they are slower, and a second calendar could not be told apart', async () => {
    const t0 = Date.now()
    await expect(withLimit(never, 1, 60)('https://www.googleapis.com/calendar/v3/calendars')).rejects.toMatchObject({ name: 'TimeoutError' })
    expect(Date.now() - t0).toBeGreaterThan(40)
  })
  it('an answer that breaks off halfway is a failure, never a success without an id', async () => {
    const cut = { clientId: '', clientSecret: '', fetch: (async () => new Response('{"id": "ev', { status: 200 })) as typeof fetch }
    await expect(createEvent(cut, 'at', { bookingId: 'b9', summary: '', description: '', start: new Date(), end: new Date(), guestEmail: 'r@x.io', guestName: 'R', meet: false })).rejects.toThrow()
  })
})
