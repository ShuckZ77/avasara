import { describe, expect, it } from 'vitest'
import { accessToken, busy, cancelEvent, createEvent, exchangeCode, GoogleRevoked, moveEvent } from './google.ts'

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
  it('free/busy: primary calendar, times only', async () => {
    const { g, calls } = fakeGoogle(() => ({ body: { calendars: { primary: { busy: [{ start: '2027-01-04T05:00:00Z', end: '2027-01-04T06:00:00Z' }] } } } }))
    const b = await busy(g, 'at', new Date('2027-01-04T00:00:00Z'), new Date('2027-01-05T00:00:00Z'))
    expect(b).toEqual([{ start: new Date('2027-01-04T05:00:00Z'), end: new Date('2027-01-04T06:00:00Z') }])
    expect(JSON.parse(calls[0].body)).toMatchObject({ items: [{ id: 'primary' }] })
    expect(calls[0].headers.get('Authorization')).toBe('Bearer at')
  })
  it('creates an event with a Meet link and invites the guest; move and cancel tell the guest too', async () => {
    const { g, calls } = fakeGoogle((url, init) => (init.method === 'POST'
      ? { body: { id: 'evt1', conferenceData: { entryPoints: [{ entryPointType: 'video', uri: 'https://meet.google.com/abc-defg-hij' }] } } }
      : init.method === 'DELETE' ? { status: 410 } : { body: {} }))
    const e = await createEvent(g, 'at', { requestId: 'b1', summary: 'Intro call', description: 'd', start: new Date('2027-01-04T05:00:00Z'), end: new Date('2027-01-04T05:30:00Z'), guestEmail: 'r@x.io', guestName: 'Rahul', meet: true })
    expect(e).toEqual({ id: 'evt1', meetUrl: 'https://meet.google.com/abc-defg-hij' })
    expect(calls[0].url.searchParams.get('conferenceDataVersion')).toBe('1')
    expect(calls[0].url.searchParams.get('sendUpdates')).toBe('all')
    expect(JSON.parse(calls[0].body)).toMatchObject({ attendees: [{ email: 'r@x.io' }], conferenceData: { createRequest: { requestId: 'b1', conferenceSolutionKey: { type: 'hangoutsMeet' } } } })
    await moveEvent(g, 'at', 'evt1', new Date('2027-01-04T06:00:00Z'), new Date('2027-01-04T06:30:00Z'))
    expect(calls[1]).toMatchObject({ method: 'PATCH' })
    await cancelEvent(g, 'at', 'evt1') // already gone (410) counts as done
    expect(calls[2].url.searchParams.get('sendUpdates')).toBe('all')
  })
  it('a phone call or in-person meeting gets no Meet link', async () => {
    const { g, calls } = fakeGoogle(() => ({ body: { id: 'evt2' } }))
    const e = await createEvent(g, 'at', { requestId: 'b2', summary: 'Call', description: '', start: new Date('2027-01-04T05:00:00Z'), end: new Date('2027-01-04T05:30:00Z'), guestEmail: 'r@x.io', guestName: 'Rahul', meet: false })
    expect(e).toEqual({ id: 'evt2', meetUrl: null })
    expect(JSON.parse(calls[0].body)).not.toHaveProperty('conferenceData')
  })
})
