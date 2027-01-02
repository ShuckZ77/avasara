import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { AvasaraError } from '@core/model.ts'
import { useAlerts } from '@/hooks/useAlerts'
import { AlertsCard } from './AlertsCard'
import { AlertsStep } from './AlertsStep'

const lib = vi.hoisted(() => ({ look: vi.fn(), subscribe: vi.fn(), sendTest: vi.fn(), forgetDevice: vi.fn(), remembered: vi.fn() }))
vi.mock('@/lib/push', () => lib)
vi.mock('@/data/store', () => ({ getStore: () => store }))
let store: { push?: object }
const ask = vi.fn<() => Promise<NotificationPermission>>()

function Home() { const a = useAlerts(); return <><AlertsStep {...a} /><AlertsCard {...a} /></> }
const at = (view: string, others = 0) => lib.look.mockResolvedValue({ view, key: 'k', others })
const title = () => screen.queryByRole('heading', { name: 'Alerts on this device' })
const press = (name: string, n = 0) => act(async () => { fireEvent.click(screen.getAllByRole('button', { name })[n]) })
beforeEach(() => {
  store = { push: { status: vi.fn() } }
  for (const f of Object.values(lib)) f.mockReset()
  lib.sendTest.mockResolvedValue(true); lib.subscribe.mockResolvedValue({ others: 1 }); lib.forgetDevice.mockResolvedValue(undefined)
  vi.stubGlobal('Notification', { permission: 'default', requestPermission: ask })
  ask.mockReset().mockResolvedValue('granted')
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); localStorage.clear() })

test('not set up (no key or no table), or the demo: nothing is shown, not even for a moment', async () => {
  lib.look.mockResolvedValue(null)
  const { container, unmount } = render(<Home />)
  expect(container).toBeEmptyDOMElement()
  await act(async () => {})
  expect(container).toBeEmptyDOMElement()
  unmount(); store = {}
  expect(render(<Home />).container).toBeEmptyDOMElement()
})

test('off: asks only after the tap, turns on, and sends a test by itself', async () => {
  at('off')
  render(<Home />)
  await screen.findByText('An alert the moment someone books, moves or cancels.')
  expect(screen.getByText('Guest names can show on your lock screen.')).toBeInTheDocument()
  expect(ask).not.toHaveBeenCalled()
  let answer!: (p: NotificationPermission) => void
  ask.mockReturnValue(new Promise((r) => { answer = r }))
  await press('Turn on alerts', 1)
  expect(screen.getAllByText('Your browser is asking. Choose Allow.')).toHaveLength(2)
  expect(screen.getAllByRole('button', { name: 'Turn on alerts' })[1]).toBeDisabled()
  await act(async () => answer('granted'))
  expect(lib.subscribe).toHaveBeenCalledWith(store.push, 'k')
  expect(lib.sendTest).toHaveBeenCalledTimes(1)
  expect(screen.getByText('This device gets alerts. Also on for 1 other device.')).toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent(/^Test sent\. Didn't see it\?/)
  expect(screen.queryByText('Get told when someone books')).toBeNull()
  await press('Turn off')
  expect(lib.forgetDevice).toHaveBeenCalled()
  expect(screen.getByText('Off')).toBeInTheDocument()
})

test('the host says no, or closes the question', async () => {
  at('off'); ask.mockResolvedValueOnce('default').mockResolvedValueOnce('denied')
  render(<Home />)
  await screen.findByText('Off')
  await press('Turn on alerts', 1)
  expect(screen.getByText('Off')).toBeInTheDocument()
  await press('Turn on alerts', 1)
  expect(screen.getByText(/^Alerts are blocked in this browser/)).toBeInTheDocument()
  at('off'); await press('Check again')
  expect(screen.getByText('Off')).toBeInTheDocument()
  expect(lib.subscribe).not.toHaveBeenCalled()
})

test.each([
  [new AvasaraError('AVA-2005', "This browser's alert service isn't supported."), /alert service isn't supported/],
  [new DOMException('push service error', 'AbortError'), /couldn't turn on alerts/],
])('turning on fails: said plainly, and it stays off', async (error, text) => {
  at('off'); lib.subscribe.mockRejectedValue(error)
  render(<Home />)
  await screen.findByText('Off')
  await press('Turn on alerts', 1)
  expect(screen.getByRole('alert')).toHaveTextContent(text)
  expect(screen.getByText('Off')).toBeInTheDocument()
})

/** The browser remembers the answer, as a real one does. */
const answers = (permission: NotificationPermission) => ask.mockImplementation(async () => { vi.stubGlobal('Notification', { permission, requestPermission: ask }); return permission })
const step = () => within(screen.getByRole('region', { name: /^(Get told|Alerts are)/ }))

test('turned on from the next step: allowed, then it fails. The step stays and says so; trying again works, and Done closes it', async () => {
  at('off'); answers('granted'); lib.subscribe.mockRejectedValueOnce(new DOMException('push service error', 'AbortError'))
  render(<Home />)
  await screen.findByText('Get told when someone books')
  await press('Turn on alerts')
  expect(step().getByText(/couldn't turn on alerts/)).toBeInTheDocument()
  await press('Try again')
  expect(step().getByRole('heading')).toHaveTextContent('Alerts are on')
  expect(step().getByText(/^Test sent/)).toBeInTheDocument()
  await press('Done')
  expect(screen.queryByText('Alerts are on')).toBeNull()
  expect(screen.getByText(/^This device gets alerts/)).toBeInTheDocument()
})

test('refused from the next step: it says where the way back is', async () => {
  at('off'); answers('denied')
  render(<Home />)
  await screen.findByText('Get told when someone books')
  await press('Turn on alerts')
  expect(step().getByRole('heading')).toHaveTextContent('Alerts are blocked in this browser')
})

test('on an iPhone in Safari: the steps open in place', async () => {
  at('iphone')
  render(<Home />)
  await screen.findByText(/On iPhone/)
  await press('Show me how')
  expect(screen.getAllByRole('listitem')).toHaveLength(4)
  expect(screen.queryByText('Get told when someone books')).toBeNull()
})

test('no connection: the last state stays, and nothing can be pressed', async () => {
  lib.remembered.mockReturnValue('on'); lib.look.mockRejectedValue(new Error('x'))
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  render(<Home />)
  expect(screen.getByText('Checking')).toBeInTheDocument()
  expect(await screen.findByText("You're offline. Reconnect to change this.")).toBeInTheDocument()
  expect(screen.getByText('This device gets alerts.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Turn off' })).toBeDisabled()
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true); at('on')
  await act(async () => { window.dispatchEvent(new Event('online')) })
  expect(screen.getByRole('button', { name: 'Turn off' })).toBeEnabled()
})

test('a test that does not arrive: looks again, and says when alerts have stopped (turned off in another tab, for example)', async () => {
  at('on')
  render(<Home />)
  await screen.findByText('On')
  lib.sendTest.mockResolvedValue(false); at('stopped')
  await press('Send a test')
  expect(screen.getByText('Alerts stopped on this device. Turn them on again.')).toBeInTheDocument()
  expect(title()).toBeInTheDocument()
})

test('the next step: "Later" hides it for 7 days; a host who already answered the browser is not asked again', async () => {
  at('off')
  const { unmount } = render(<Home />)
  await screen.findByText('Get told when someone books')
  await press('Later')
  expect(screen.queryByText('Get told when someone books')).toBeNull()
  unmount()
  const again = async (days: number) => {
    vi.spyOn(Date, 'now').mockReturnValue(new Date().getTime() + days * 86_400_000)
    const r = render(<Home />); await screen.findByText('Off')
    const shown = !!screen.queryByText('Get told when someone books'); r.unmount(); return shown
  }
  expect(await again(6)).toBe(false)
  expect(await again(8)).toBe(true)
  vi.stubGlobal('Notification', { permission: 'granted' })
  expect(await again(8)).toBe(false)
})
