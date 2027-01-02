import { useEffect, useRef, useState } from 'react'
import { Download, Trash2 } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { notOverMessage } from '@core/account.ts'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { messageOf } from '@/data/errors'
import { getStore } from '@/data/store'
import { useSchema } from '@/hooks/useSchema'
import { myDataFile } from '@/lib/my-data'
import { forgetDevice } from '@/lib/push'
import { SaveStatus, type SaveState } from './SaveStatus'

/** Profile: download everything as one file, or delete the account. */
export function YourData({ handle }: { handle: string }) {
  const [status, setStatus] = useState<SaveState>({ kind: 'idle' })
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<number | null>(null) // the box is open; this many meetings are not over

  async function run(work: () => Promise<SaveState>) {
    setBusy(true)
    setStatus({ kind: 'idle' })
    try { setStatus(await work()) } catch (e) { setStatus({ kind: 'error', message: messageOf(e) }) } finally { setBusy(false) }
  }
  const download = () => run(async () => {
    const url = URL.createObjectURL(new Blob([myDataFile(await getStore().exportMyData())], { type: 'application/json' }))
    Object.assign(document.createElement('a'), { href: url, download: `avasara-my-data-${new Date().toISOString().slice(0, 10)}.json` }).click()
    URL.revokeObjectURL(url)
    return { kind: 'saved', message: 'Downloaded. The file holds your guests’ details too, so keep it safe.' }
  })
  const askToDelete = () => run(async () => {
    const now = Date.now()
    setOpen((await getStore().listMyBookings()).filter((b) => b.status !== 'cancelled' && b.end.getTime() > now).length)
    return { kind: 'idle' }
  })

  return (
    <section aria-labelledby="your-data" className="mt-6 grid gap-4 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div>
        <h2 id="your-data" className="text-xl">Your data</h2>
        <p className="mt-1 text-[14px] text-muted-foreground">One file with your profile, hours, meeting types, and all bookings with their notes.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={busy} onClick={download}><Download aria-hidden="true" />Download my data</Button>
        <Button type="button" variant="destructive" disabled={busy} onClick={askToDelete}><Trash2 aria-hidden="true" />Delete my account</Button>
      </div>
      <SaveStatus state={status} />
      {open !== null && <DeleteBox handle={handle} notOver={open} onClose={() => setOpen(null)} />}
    </section>
  )
}

function DeleteBox({ handle, notOver, onClose }: { handle: string; notOver: number; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const navigate = useNavigate()
  const cloud = getStore().kind === 'supabase'
  const nameKept = (useSchema() ?? 0) >= 15
  const [typed, setTyped] = useState('')
  const [state, setState] = useState<'ask' | 'busy' | { googleRevoked: boolean }>('ask')
  const [error, setError] = useState('')
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) { d.showModal(); d.focus() } // the box, not the field: no keyboard over the text on a phone
    return () => d?.close()
  }, [])
  const done = typeof state === 'object'
  const close = () => { if (done) navigate('/', { replace: true }); else if (state !== 'busy') onClose() }
  // Chrome closes a dialog on repeated Escape even when onCancel says no. While deleting it opens again, so the result is seen.
  // https://html.spec.whatwg.org/multipage/interaction.html#close-request
  const closed = () => {
    const d = ref.current
    if (!d || d.open) return
    if (state === 'busy') d.showModal(); else close()
  }

  async function remove(e: React.FormEvent) {
    e.preventDefault()
    setState('busy')
    setError('')
    try {
      const result = await getStore().deleteMyAccount(typed)
      void forgetDevice(getStore().push) // the server has dropped it already; the browser should too
      setState(result)
    } catch (err) { setError(messageOf(err)); setState('ask') }
  }

  const text = 'text-[14.5px] text-muted-foreground'
  return (
    <dialog
      ref={ref} tabIndex={-1} aria-labelledby="delete-title"
      onCancel={(e) => { e.preventDefault(); close() }} onClose={closed}
      className="pop-in m-auto w-[min(440px,calc(100vw-32px))] rounded-2xl border border-line bg-surface p-5 text-ink shadow-lg outline-none backdrop:bg-black/50"
    >
      {done ? (
        <div role="status" className="grid gap-3">
          <h2 id="delete-title" className="text-xl">Your account is deleted</h2>
          <p className={text}>Your link no longer works, and you are signed out. Thank you for trying Avasara.</p>
          {!state.googleRevoked && <p className={text}>Google didn’t confirm that our access ended. If Avasara is still listed in your <a href="https://myaccount.google.com/connections" target="_blank" rel="noopener noreferrer">Google Account</a>, remove it there.</p>}
          <div className="mt-2 flex justify-end"><Button type="button" variant="action" autoFocus onClick={close}>Go to the front page</Button></div>
        </div>
      ) : notOver > 0 ? (
        <div className="grid gap-3">
          <h2 id="delete-title" className="text-xl">Your meetings come first</h2>
          <p className={text}>{notOverMessage(notOver)}</p>
          <p className={text}>Otherwise your guests would be left with a link that no longer works.{cloud && ' When you cancel a meeting that is in your Google Calendar, Google tells the guest.'}</p>
          <div className="mt-2 flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={close}>Keep my account</Button>
            <Button type="button" variant="action" onClick={() => navigate('/app/bookings')}>Go to Bookings</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={remove} className="grid gap-3">
          <h2 id="delete-title" className="text-xl">Delete your account?</h2>
          <p className={text}>This deletes your profile, hours, meeting types, bookings and notes. It can’t be undone, so download your data first if you want a copy.</p>
          <ul className={`${text} grid list-disc gap-1.5 pl-5`}>
            <li>Your link stops working at once.{cloud && nameKept && ` Nobody, not even you, can use the name ${handle} for 12 months.`}</li>
            {cloud && <li>Avasara’s access to your Google account ends. Events and sheets already in your Google account stay there.</li>}
            <li>Meetings you booked with other people are not cancelled.</li>
          </ul>
          {cloud && <p className={text}>Backup copies are deleted later: see the <Link to="/privacy">Privacy Policy</Link>.</p>}
          <label className="mt-1 grid gap-1.5 text-[14px] font-medium"><span>Type your link name, <b className="wrap-anywhere">{handle}</b>, to confirm</span>
            <Input value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={40} autoComplete="off" autoCapitalize="none" spellCheck={false} disabled={state === 'busy'} />
          </label>
          {error && <p role="alert" className="text-[14px] text-danger">{error}</p>}
          <div className="mt-2 flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" disabled={state === 'busy'} onClick={close}>Keep my account</Button>
            <Button type="submit" variant="destructive" disabled={state === 'busy' || typed.trim().toLowerCase() !== handle}>{state === 'busy' ? 'Deleting…' : 'Delete for good'}</Button>
          </div>
        </form>
      )}
    </dialog>
  )
}
