import { useEffect, useState } from 'react'
import { KeyRound, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CopyBox } from '@/components/host/CopyBox'
import { LoadError } from '@/components/layout/LoadError'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tip } from '@/components/ui/tip'
import { messageOf } from '@/data/errors'
import { getStore } from '@/data/store'
import type { ApiKey, SupabaseStore } from '@/data/supabase-store'
import { useConfirm } from '@/hooks/useConfirm'

const MAX_KEYS = 5
const day = (iso: string) => new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso))

/** Make, see and remove API keys. A key is shown once, right after it is made. */
export function ApiKeys() {
  const store = getStore()
  const cloud = store.kind === 'supabase' ? (store as SupabaseStore) : null
  const [keys, setKeys] = useState<ApiKey[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [name, setName] = useState('')
  const [scope, setScope] = useState<'read' | 'full'>('read')
  const [fresh, setFresh] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [ask, question] = useConfirm()

  useEffect(() => {
    if (!cloud) return
    let alive = true
    cloud.apiKeys().then(
      (k) => { if (alive) { setKeys(k); setLoadError('') } },
      (e) => { if (alive) setLoadError(messageOf(e)) },
    )
    return () => { alive = false }
  }, [cloud, attempt])

  async function change(op: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await op()
      setAttempt((n) => n + 1)
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }
  async function remove(k: ApiKey) {
    const yes = await ask({ title: `Remove “${k.name}”?`, body: 'Any program using this key stops working at once. You can make a new key any time.', yes: 'Remove key', no: 'Keep it', danger: true })
    if (yes) await change(() => cloud!.removeApiKey(k.id))
  }
  async function make(e: React.FormEvent) {
    e.preventDefault()
    await change(async () => {
      setFresh(await cloud!.createApiKey(name.trim(), scope))
      setName('')
    })
  }

  return (
    <section aria-labelledby="h-keys" className="mt-6 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <h2 id="h-keys" className="flex items-center gap-2 font-sans text-[16px] font-semibold"><KeyRound className="size-4 text-accent-ink" aria-hidden="true" />API keys</h2>
      <p className="mt-1 text-[14px] text-muted-foreground">For developers: connect your CRM, website server or scripts. <Link to="/developers" className="font-medium underline underline-offset-2">Read the developer guide</Link></p>
      {!cloud ? (
        <p className="mt-3 text-[14px]">API keys need the real app. This is local mode.</p>
      ) : loadError && !keys ? (
        <LoadError className="mt-4" message={loadError} onRetry={() => { setLoadError(''); setAttempt((n) => n + 1) }} />
      ) : !keys ? (
        <div aria-busy="true" aria-label="Loading keys" className="mt-4 h-16 animate-pulse rounded-xl bg-muted" />
      ) : (
        <>
          {fresh && (
            <div role="status" className="mt-4 rounded-xl border border-gold p-3">
              <p className="text-[14px] font-semibold">Copy your key now. You won’t see it again.</p>
              <p className="mt-0.5 mb-2 text-[13.5px] text-muted-foreground">Keep it like a password: on your server, never in a web page or a chat.</p>
              <CopyBox text={fresh} label="API key" />
              <Button variant="outline" className="mt-2" onClick={() => setFresh('')}>I’ve saved it</Button>
            </div>
          )}
          {keys.length > 0 && (
            <ul className="mt-4 grid gap-2">
              {keys.map((k) => (
                <li key={k.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-line px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium break-words">{k.name} <span className="font-normal text-muted-foreground">· {k.scope === 'full' ? 'Full access' : 'Read only'}</span></p>
                    <p className="text-[13px] text-muted-foreground"><span className="font-mono">{k.hint}…</span> · made {day(k.createdAt)} · {k.lastUsedAt ? `last used ${day(k.lastUsedAt)}` : 'not used yet'}</p>
                  </div>
                  <Tip text="Programs using this key stop working at once. We ask first.">
                    <Button variant="ghost" className="px-2.5 text-danger" disabled={busy} onClick={() => void remove(k)} aria-label={`Remove key ${k.name}`}><Trash2 className="size-4" aria-hidden="true" />Remove</Button>
                  </Tip>
                </li>
              ))}
            </ul>
          )}
          {keys.length >= MAX_KEYS ? (
            <p className="mt-4 text-[14px] text-muted-foreground">You have {MAX_KEYS} keys, the most allowed. Remove one to make another.</p>
          ) : (
            <form className="mt-4 grid gap-3" onSubmit={make}>
              <label className="grid gap-1.5 text-[14px] font-medium">Name for a new key
                <Input maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="For example: Clinic CRM" />
              </label>
              <fieldset className="grid gap-1.5 text-[14px]">
                <legend className="mb-1.5 font-medium">What it may do</legend>
                <label className="tap flex items-center gap-2"><input type="radio" name="scope" checked={scope === 'read'} onChange={() => setScope('read')} className="size-4 accent-[var(--accent-ink)]" />Read only: see free times and bookings</label>
                <label className="tap flex items-center gap-2"><input type="radio" name="scope" checked={scope === 'full'} onChange={() => setScope('full')} className="size-4 accent-[var(--accent-ink)]" />Full access: also book, move and cancel</label>
              </fieldset>
              <div><Button type="submit" variant="action" disabled={busy || !name.trim()}>{busy ? 'One moment…' : 'Make a key'}</Button></div>
            </form>
          )}
        </>
      )}
      {error && <p role="alert" className="mt-3 text-[14px] text-danger">{error}</p>}
      {question}
    </section>
  )
}
