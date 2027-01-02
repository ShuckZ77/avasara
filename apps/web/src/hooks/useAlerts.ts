import { useCallback, useEffect, useState } from 'react'
import { AvasaraError } from '@core/model.ts'
import { messageOf } from '@/data/errors'
import { getStore } from '@/data/store'
import { forgetDevice, look, remembered, sendTest, subscribe, type Alerts, type AlertsView } from '@/lib/push'

export type AlertsState = ReturnType<typeof useAlerts>

/** Alerts on this device, asked once per page: My Home's card and its "next step" share this. `view` null: show nothing
 *  (not set up yet, demo). */
export function useAlerts() {
  const push = getStore().push
  // Only a device that has seen alerts before shows "Checking"; otherwise the card would flash before the key exists.
  const [state, setState] = useState<Alerts | 'checking' | null>(() => (push && remembered() ? 'checking' : null))
  const [busy, setBusy] = useState<'' | 'asking' | 'on' | 'off' | 'test'>('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [online, setOnline] = useState(() => navigator.onLine)

  const check = useCallback(() => push && look(push).then((s) => { setState(s); setError('') }, (e) => {
    // Keep the last state we knew.
    setState((s) => (s !== 'checking' ? s : { view: remembered() === 'on' ? 'on' : 'off', key: null, others: 0 }))
    if (navigator.onLine) setError(messageOf(e))
  }), [push])
  useEffect(() => { void check() }, [check])
  useEffect(() => {
    const on = () => { setOnline(true); void check() }, off = () => setOnline(false)
    window.addEventListener('online', on); window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [check])

  const to = (view: AlertsView, others?: number) => setState((s) => (s && s !== 'checking' ? { ...s, view, others: others ?? s.others } : s))
  async function test() {
    if (!push) return
    setBusy('test'); setNote(''); setError('')
    try {
      if (await sendTest(push)) setNote("Test sent. Didn't see it? Check Do Not Disturb and this browser's notification settings.")
      else { setError("The test didn't go through. Try again."); setState(await look(push)) }
    } catch (e) { setError(messageOf(e)) } finally { setBusy('') }
  }
  /** Asks the browser only now: a site that was refused can't ask again. iPhones need this call right in the tap.
   *  https://web.dev/articles/push-notifications-permissions-ux */
  async function turnOn() {
    if (!push || !state || state === 'checking') return
    setBusy('asking'); setNote(''); setError('')
    try {
      const allowed = await Notification.requestPermission()
      if (allowed === 'denied') to('blocked')
      if (allowed !== 'granted') return
      setBusy('on')
      const key = state.key ?? (await push.status()).key
      if (!key) return setState(null)
      to('on', (await subscribe(push, key)).others)
      await test()
    } catch (e) {
      setError(e instanceof AvasaraError ? e.message : "This browser couldn't turn on alerts. Try again, or use Chrome or Edge.")
    } finally { setBusy('') }
  }
  async function turnOff() {
    setBusy('off'); setNote(''); setError('')
    await forgetDevice(push)
    to('off'); setBusy('')
  }
  return { view: state === 'checking' ? 'checking' as const : state?.view ?? null, others: state && state !== 'checking' ? state.others : 0, busy, note, error, online, check, test, turnOn, turnOff }
}
