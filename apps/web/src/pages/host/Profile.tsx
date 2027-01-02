import { Suspense, lazy, useEffect, useState } from 'react'
import { AlertTriangle, Check, Globe } from 'lucide-react'
import { Link } from 'react-router-dom'
import { AvasaraError, handleProblem } from '@core/model.ts'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SaveStatus, type SaveState } from '@/components/host/SaveStatus'
import { YourData } from '@/components/host/YourData'
import { getStore } from '@/data/store'
import { useConfirm } from '@/hooks/useConfirm'
import { useHostArea } from '@/hooks/useHostArea'
import { useSchema } from '@/hooks/useSchema'
import { zoneLongName } from '@/lib/format'
import { linkFor } from '@/lib/links'
import { cn } from '@/lib/utils'
import { messageOf } from '@/data/errors'
import { PLACEHOLDER } from '@/lib/personas'

const TimeZonePicker = lazy(() => import('@/components/booking/TimeZonePicker').then((m) => ({ default: m.TimeZonePicker })))

/** Name, headline, place, time zone and link name. */
export function Profile() {
  const { host, setHost } = useHostArea()
  const p = host.profile
  const [name, setName] = useState(p.name)
  const [headline, setHeadline] = useState(p.headline ?? '')
  const [place, setPlace] = useState(p.place ?? '')
  const [tz, setTz] = useState(p.timeZone)
  const [tzOpen, setTzOpen] = useState(false)
  const [handle, setHandle] = useState(p.handle)
  const [checked, setChecked] = useState<{ handle: string; free: boolean; error?: string } | null>(null)
  const [tries, setTries] = useState(0)
  const [status, setStatus] = useState<SaveState>({ kind: 'idle' })
  const [ask, question] = useConfirm()
  const oldName = (useSchema() ?? 0) >= 15 ? 'Nobody else can take the old name for 12 months.' : 'Someone else could take the old name.'

  const handleChanged = handle !== p.handle
  const problem = handleProblem(handle)
  const handleState = !handleChanged ? 'same' : problem ? 'bad' : checked?.handle === handle ? (checked.error ? 'error' : checked.free ? 'free' : 'taken') : 'checking'
  useEffect(() => {
    if (!handleChanged || problem) return
    const t = window.setTimeout(async () => {
      try {
        setChecked({ handle, free: await getStore().isHandleAvailable(handle) })
      } catch (e) {
        setChecked({ handle, free: false, error: messageOf(e) })
      }
    }, 300)
    return () => window.clearTimeout(t)
  }, [handle, handleChanged, problem, tries])

  const dirty = name !== p.name || headline !== (p.headline ?? '') || place !== (p.place ?? '') || tz !== p.timeZone || handleChanged
  const canSave = dirty && name.trim().length >= 2 && (handleState === 'same' || handleState === 'free')

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (handleChanged && !await ask({ title: 'Change your link?', body: `Your new link ends in /u/${handle}. The old one, /u/${p.handle}, stops working at once. ${oldName}`, yes: 'Change link', no: 'Keep old link' })) return
    setStatus({ kind: 'saving' })
    try {
      setHost(await getStore().saveProfile({ name, headline, place, timeZone: tz, handle }))
      setStatus({ kind: 'saved' })
    } catch (err) {
      setStatus({ kind: 'error', message: err instanceof AvasaraError ? err.message : 'Something went wrong. Try again.' })
    }
  }

  return (<>
    <form className="enter" onSubmit={save}>
      <h1 className="text-3xl">Profile</h1>
      <p className="mt-1 text-[14.5px] text-muted-foreground">What people see on your booking page.</p>

      <div className="mt-6 grid gap-5 rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <span className="grid size-14 shrink-0 place-items-center rounded-full bg-action-tint text-lg font-semibold" aria-hidden="true">
            {name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('')}
          </span>
          <p className="text-[13.5px] text-muted-foreground">Your initials are used as your picture for now.</p>
        </div>
        <label className="grid gap-1.5 text-[14px] font-medium">Name
          <Input maxLength={80} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </label>
        <label className="grid gap-1.5 text-[14px] font-medium">Headline <span className="-mt-1 font-normal text-muted-foreground">One line, e.g. “{PLACEHOLDER.headline}”</span>
          <Input maxLength={120} placeholder={PLACEHOLDER.headline} value={headline} onChange={(e) => setHeadline(e.target.value)} />
        </label>
        <label className="grid gap-1.5 text-[14px] font-medium">Place <span className="-mt-1 font-normal text-muted-foreground">Shown to guests in other time zones</span>
          <Input maxLength={60} value={place} onChange={(e) => setPlace(e.target.value)} placeholder="India" />
        </label>
        <div className="grid gap-1.5 text-[14px]">
          <span className="font-medium">Time zone</span>
          <p className="flex flex-wrap items-center gap-2"><Globe className="size-4 text-muted-foreground" aria-hidden="true" />{zoneLongName(tz)}
            <button type="button" onClick={() => setTzOpen(true)} aria-label="Change time zone" className="tap font-medium text-accent-ink hover:underline">Change</button>
          </p>
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="p-handle" className="text-[14px] font-medium">Link name</label>
          <Input id="p-handle" maxLength={30} value={handle} onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/\s+/g, '-'))} aria-describedby="p-handle-msg" spellCheck={false} autoCapitalize="none" />
          <p id="p-handle-msg" aria-live="polite" className={cn('flex items-center gap-1.5 text-[13px]', handleState === 'bad' || handleState === 'taken' || handleState === 'error' ? 'text-danger' : handleState === 'free' ? 'text-success' : 'text-muted-foreground')}>
            {handleState === 'same' ? <span className="break-all">{linkFor(handle)}</span>
              : handleState === 'bad' ? problem
              : handleState === 'taken' ? 'That link name is taken. Try another.'
              : handleState === 'error' ? <>{checked?.error} <button type="button" className="font-medium text-accent-ink underline" onClick={() => setTries((n) => n + 1)}>Check again</button></>
              : handleState === 'free' ? <><Check className="size-3.5" aria-hidden="true" />Available</>
              : 'Checking…'}
          </p>
          {handleChanged && handleState === 'free' && (
            <p className="flex items-start gap-2 rounded-xl border border-warning/40 bg-warning-tint px-3 py-2 text-[13.5px] text-warning">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              Your old link …/u/{p.handle} will stop working. Update it wherever you shared it. {oldName}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="action" disabled={!canSave || status.kind === 'saving'}>Save profile</Button>
          <SaveStatus state={status} />
        </div>
      </div>
      <p className="mt-5 text-[14px]"><Link to="/status" className="tap">Help and status</Link></p>
      {question}
      {tzOpen && (
        <Suspense fallback={null}>
          <TimeZonePicker open={tzOpen} onOpenChange={setTzOpen} value={tz} onChange={setTz} />
        </Suspense>
      )}
    </form>
    <YourData handle={p.handle} />
  </>)
}
