// The booking form's bot check, with a stand-in for Cloudflare's script.
import { act, renderHook } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { botCheckKey, useBotCheck } from './turnstile'

type Opts = Parameters<NonNullable<Window['turnstile']>['render']>[1]
let opts: Opts
const reset = vi.fn()
const remove = vi.fn()
let hook: { current: ReturnType<typeof useBotCheck> }
const bot = { pass: () => hook.current.pass(), renew: () => hook.current.renew(), get visible() { return hook.current.visible } }
const show = async (siteKey?: string) => {
  hook = renderHook(() => useBotCheck(siteKey, 50), { wrapper: StrictMode }).result
  await act(async () => hook.current.box(document.createElement('div')))
}

beforeEach(() => { window.turnstile = { render: vi.fn((_e, o) => { opts = o; return 'w1' }), reset, remove } })
afterEach(() => { delete window.turnstile; document.head.querySelectorAll('script').forEach((s) => s.remove()); vi.clearAllMocks() })

describe('bot check', () => {
  it('is on only in cloud builds with a site key', () => {
    const env = (o: object) => o as ImportMetaEnv
    expect(botCheckKey(env({ VITE_DATA_STORE: 'supabase', VITE_TURNSTILE_SITE_KEY: ' k ' }))).toBe('k')
    expect(botCheckKey(env({ VITE_DATA_STORE: 'supabase', VITE_TURNSTILE_SITE_KEY: '' }))).toBeUndefined()
    expect(botCheckKey(env({ VITE_DATA_STORE: 'local', VITE_TURNSTILE_SITE_KEY: 'k' }))).toBeUndefined()
  })
  it('off: loads nothing and passes straight away', async () => {
    await show()
    expect(window.turnstile!.render).not.toHaveBeenCalled()
    expect(await bot.pass()).toEqual({})
  })
  it('waits for the token, and asks for a new one after a failed try', async () => {
    await show('k')
    expect(opts).toMatchObject({ sitekey: 'k', action: 'book', appearance: 'interaction-only' })
    const waiting = bot.pass()
    act(() => opts.callback('t1'))
    expect(await waiting).toEqual({ token: 't1' })
    act(() => bot.renew())
    expect(reset).toHaveBeenCalledWith('w1')
    const again = bot.pass()
    act(() => opts.callback('t2'))
    expect(await again).toEqual({ token: 't2' })
  })
  it('says when the guest must tick the box; never waits forever', async () => {
    await show('k')
    expect(await bot.pass()).toEqual({}) // nothing came within the wait: the server decides
    act(() => opts['before-interactive-callback']())
    expect(bot.visible).toBe(true)
    expect(await bot.pass()).toEqual({ needsClick: true })
    act(() => opts.callback('t'))
    expect(bot.visible).toBe(false)
  })
  it('a blocked script does not break the form', async () => {
    delete window.turnstile
    await show('k')
    const s = document.head.querySelector<HTMLScriptElement>('script[src^="https://challenges.cloudflare.com/"]')!
    await act(async () => { s.dispatchEvent(new Event('error')) })
    expect(await bot.pass()).toEqual({})
  })
})
