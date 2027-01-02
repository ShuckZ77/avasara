import { beforeEach, describe, expect, it } from 'vitest'
import { deleteAccount, type AccountDeps } from './account-api.ts'
import type { HostCalendar } from './booking-api.ts'
import { GoogleError, GoogleRevoked } from './google.ts'

const ID = '11111111-1111-4111-8111-111111111111'
let calls: string[], open: number[], down: string | null, d: AccountDeps
const code = async (p: Promise<unknown>) => { try { await p } catch (e) { return (e as { code?: string }).code ?? String(e) } return 'ok' }
const step = (name: string) => { calls.push(name); if (down === name) throw new Error('down') }

beforeEach(() => {
  calls = []; open = []; down = null
  let user = true, token: string | null = 'encrypted'
  d = {
    userFromJwt: async (jwt) => (jwt !== 'good' ? null : user ? ID : 'deleted'),
    linkName: async () => 'anita',
    openMeetings: async () => open.shift() ?? 0,
    loadToken: async () => token,
    revoke: async () => { step('revoke'); return true },
    deleteToken: async () => { step('token'); token = null },
    cancelledEvents: async () => [],
    calendar: async () => null,
    log: () => {},
    deleteUser: async (id) => { step('user'); calls.push(id); user = false },
  }
})
const run = (body: object = {}, auth: string | null = 'Bearer good') => deleteAccount({ action: 'delete-account', confirm: 'anita', ...body }, auth, d)

describe('delete my account', () => {
  it('ends Google access first, then deletes the signed-in person, never an id from the request', async () => {
    expect(await run({ id: 'someone-else', hostId: 'someone-else', confirm: ' Anita ' })).toEqual({ ok: true, googleRevoked: true })
    expect(calls).toEqual(['revoke', 'token', 'user', ID])
  })
  it('without a session, or without the right link name, nothing happens', async () => {
    expect(await code(run({}, null))).toBe('AVA-1001')
    expect(await code(run({}, 'Bearer bad'))).toBe('AVA-1001')
    for (const confirm of ['priya', '', undefined, 1]) expect(await code(run({ confirm }))).toBe('AVA-2005')
    d.linkName = async () => null
    for (const confirm of ['', 'null']) expect(await code(run({ confirm }))).toBe('AVA-2005')
    expect(calls).toEqual([])
  })
  it('meetings that are not over: refused in plain words, and Google stays connected', async () => {
    open = [2]
    await expect(run()).rejects.toMatchObject({ code: 'AVA-2008', message: expect.stringContaining('2 meetings that are not over') })
    open = [1]
    await expect(run()).rejects.toMatchObject({ code: 'AVA-2008', message: expect.stringContaining('1 meeting that is not over') })
    expect(calls).toEqual([])
  })
  it('someone books at the last moment: the account stays', async () => {
    open = [0, 1]
    await expect(run()).rejects.toMatchObject({ code: 'AVA-2008', message: expect.stringContaining('reconnect it on My Home') })
    expect(calls).toEqual(['revoke', 'token'])
  })
  it('Google does not confirm: the account goes, and the host is told', async () => {
    d.revoke = async () => false
    expect(await run()).toEqual({ ok: true, googleRevoked: false })
  })
  it('never connected to Google: nothing to end', async () => {
    d.loadToken = async () => null
    expect(await run()).toEqual({ ok: true, googleRevoked: true })
    expect(calls).toEqual(['user', ID])
  })
  it.each(['token', 'user'])('fails at "%s": asking again finishes the job', async (at) => {
    down = at
    expect(await code(run())).not.toBe('ok')
    down = null
    expect(await run()).toMatchObject({ ok: true })
    expect(calls.at(-1)).toBe(ID)
  })
  it('Google did not confirm and the first try stopped half way: asking again never claims that it did', async () => {
    let confirmed = false
    d.revoke = async () => confirmed
    down = 'user'
    expect(await code(run())).toBe('AVA-2009')
    down = null
    d.deleteUser = async () => {}
    expect(await run()).toEqual({ ok: true, googleRevoked: false })
    confirmed = true
    expect(await run()).toEqual({ ok: true, googleRevoked: true })
  })
  it('stopped after Google was disconnected: the host learns that, not just "something went wrong"', async () => {
    down = 'user'
    await expect(run()).rejects.toMatchObject({ code: 'AVA-2009', message: expect.stringContaining('connect Google again on My Home') })
  })
  it('the answer got lost and the host asks again: already deleted is fine', async () => {
    await run()
    calls.length = 0
    expect(await run()).toEqual({ ok: true, googleRevoked: false }) // we no longer know, so the page shows how to check
    expect(calls).toEqual([])
  })

  describe('a cancelled meeting Google may not know about yet', () => {
    const google = (cancel: () => Promise<'removed'>) => {
      d.cancelledEvents = async () => [{ google_event_id: 'e1', google_calendar_id: 'c1' }, { google_event_id: 'e2', google_calendar_id: null }]
      d.calendar = async () => ({ cancel: async (id: string, cal?: string | null) => { calls.push(`cancel ${id} ${cal}`); return cancel() } }) as unknown as HostCalendar
    }
    it('is removed in Google while we still may, so the guest is told', async () => {
      google(async () => 'removed')
      expect(await run()).toEqual({ ok: true, googleRevoked: true })
      expect(calls).toEqual(['cancel e1 c1', 'cancel e2 null', 'revoke', 'token', 'user', ID])
    })
    it.each([['down', new GoogleError('503', 503)], ['busy', new GoogleError('Rate Limit Exceeded', 403)], ['silent', new DOMException('slow', 'TimeoutError')]])('Google is %s: nothing is deleted or disconnected yet', async (_, e) => {
      google(async () => { throw e })
      expect(await code(run())).toBe('AVA-4002')
      expect(calls).not.toContain('revoke')
      expect(calls).not.toContain('user')
    })
    it.each([['access is gone', new GoogleRevoked('invalid_grant')], ['not allowed', new GoogleError('Insufficient Permission', 403)]])('%s for good: does not block deleting', async (_, e) => {
      google(async () => { throw e })
      expect(await run()).toMatchObject({ ok: true })
    })
    it('the connection itself turns out to be gone: does not block deleting', async () => {
      google(async () => 'removed')
      d.calendar = async () => { throw new GoogleRevoked('invalid_grant') }
      expect(await run()).toMatchObject({ ok: true })
    })
  })
})
