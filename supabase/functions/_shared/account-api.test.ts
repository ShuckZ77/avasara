import { beforeEach, describe, expect, it } from 'vitest'
import { deleteAccount, type AccountDeps } from './account-api.ts'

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
  it('the answer got lost and the host asks again: already deleted is fine', async () => {
    await run()
    calls.length = 0
    expect(await run()).toEqual({ ok: true, googleRevoked: false }) // we no longer know, so the page shows how to check
    expect(calls).toEqual([])
  })
})
