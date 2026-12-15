// What people see when they press, hover, or when something fails.
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HostShell } from '@/components/host/HostShell'
import { SaveStatus } from '@/components/host/SaveStatus'
import { PageBoundary } from '@/components/layout/PageBoundary'
import { LocalStore } from '@/data/local-store'
import { setStore } from '@/data/store'
import { avaError } from '@/data/errors'
import { useConfirm } from '@/hooks/useConfirm'
import { Meetings } from '@/pages/host/Meetings'
import { Tip } from './tip'

describe('Tip', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })
  const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })
  it('appears on mouse hover after a moment, describes the button, and Escape hides it; a finger tap never shows it', () => {
    render(<Tip text="Hide it from your page"><button>Pause</button></Tip>)
    const wrap = screen.getByRole('button').parentElement!
    // jsdom has no PointerEvent, so say which pointer it is ourselves.
    const over = (pointerType: string) => fireEvent(wrap, Object.defineProperty(new MouseEvent('pointerover', { bubbles: true }), 'pointerType', { value: pointerType }))
    over('touch'); wait(1000)
    expect(screen.queryByRole('tooltip')).toBeNull()
    over('mouse'); wait(400)
    expect(screen.getByRole('button')).toHaveAccessibleDescription('Hide it from your page')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('tooltip')).toBeNull()
  })
})

describe('useConfirm', () => {
  it('buttons say what they do; outside or Escape means no', async () => {
    const got: boolean[] = []
    function Page() {
      const [ask, question] = useConfirm()
      return <><button onClick={async () => got.push(await ask({ title: 'Cancel?', body: 'b', yes: 'Cancel booking', no: 'Keep booking' }))}>go</button>{question}</>
    }
    render(<Page />)
    const go = () => fireEvent.click(screen.getByText('go'))
    go(); await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Cancel booking' })))
    go(); await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Keep booking' })))
    go(); await act(async () => { fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true })) })
    expect(got).toEqual([true, false, false])
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('when things fail', () => {
  it('a crashed page shows a way out instead of a blank screen, and another page works', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    const Crash = (): never => { throw new Error('boom') }
    const { rerender } = render(<PageBoundary at="/a"><Crash /></PageBoundary>)
    expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument()
    rerender(<PageBoundary at="/b"><p>fine</p></PageBoundary>)
    expect(screen.getByText('fine')).toBeInTheDocument()
    quiet.mockRestore()
  })
  it('a failed save offers Try again', () => {
    const retry = vi.fn()
    render(<SaveStatus state={{ kind: 'error', message: 'No connection.', retry }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalled()
  })
  it('offline is not "signed out": the dashboard says so and can retry', async () => {
    const store = new LocalStore()
    const real = store.currentHost.bind(store)
    let offline = true
    store.currentHost = async () => { if (offline) throw avaError('AVA-9003'); return real() }
    setStore(store)
    render(<MemoryRouter initialEntries={['/app']}><Routes><Route path="/app" element={<HostShell />} /><Route path="/login" element={<p>login page</p>} /></Routes></MemoryRouter>)
    expect(await screen.findByText(/Check your connection/)).toBeInTheDocument()
    expect(screen.queryByText('login page')).toBeNull()
    offline = false
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('login page')).toBeInTheDocument() // really signed out
    setStore(null)
  })
})

describe('Meetings buttons', () => {
  it('show words, explain why the last meeting cannot be paused, and Undo a pause', async () => {
    localStorage.clear()
    const store = new LocalStore()
    setStore(store)
    await store.signIn()
    await store.completeSetup({ name: 'Anita Rao', handle: 'anita', timeZone: 'Asia/Kolkata', weekly: [{ weekday: 1, start: '09:00', end: '17:00' }], firstEvent: { title: 'Intro call', durationMin: 30, meeting: 'Google Meet' } })
    render(<MemoryRouter initialEntries={['/app']}><Routes><Route path="/app" element={<HostShell />}><Route index element={<Meetings />} /></Route></Routes></MemoryRouter>)
    expect(await screen.findByRole('button', { name: 'Pause Intro call' })).toHaveTextContent('Pause')
    expect(screen.getByRole('button', { name: 'Pause Intro call' })).toBeDisabled()
    expect(screen.getByText(/needs at least one meeting/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'New meeting type' }))
    fireEvent.click(screen.getByRole('button', { name: 'Interview' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add meeting type' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Pause Interview' }))
    expect(await screen.findByText(/Interview is paused. Guests can't see it/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(await screen.findByText('Interview is back on your page.', { exact: false })).toBeInTheDocument()
    setStore(null)
  })
})
