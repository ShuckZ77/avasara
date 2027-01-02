import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import type { HostAccount } from '@core/model.ts'
import { ArrowLeft, ArrowRight, Check, Globe, Loader2 } from 'lucide-react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { AvasaraError, handleProblem, GOOGLE_MEET, IN_PERSON, usesOwnLink } from '@core/model.ts'
import { goodJoinLink } from '@core/invite.ts'
import { linkPlace } from '@core/place.ts'
import type { WeeklyHours } from '@core/types.ts'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ConnectStep } from '@/components/host/ConnectStep'
import { HoursEditor } from '@/components/host/HoursEditor'
import { MeetingPlace } from '@/components/host/MeetingPlace'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { badHours } from '@/data/rules'
import { getStore } from '@/data/store'
import { LoadError } from '@/components/layout/LoadError'
import { googleClientId } from '@/hooks/useGoogle'
import { useHost } from '@/hooks/useHost'
import { useSchema } from '@/hooks/useSchema'
import { track } from '@/lib/analytics'
import { zoneLongName } from '@/lib/format'
import { cn } from '@/lib/utils'
import { messageOf } from '@/data/errors'
import { sortHours } from '@/lib/hours'
import { linkFor } from '@/lib/links'
import { includes, type MeetingTemplate } from '@/lib/meeting-templates'
import { hostSource } from '@/lib/source'
import { PLACEHOLDER } from '@/lib/personas'
import { TemplateChips } from '@/components/host/TemplateChips'

const TimeZonePicker = lazy(() => import('@/components/booking/TimeZonePicker').then((m) => ({ default: m.TimeZonePicker })))

const DURATIONS = [15, 30, 45, 60, 90]

const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30)

/** From sign-in to a working booking link: link name -> hours -> first meeting. Then, where there is a Google to connect, the calendar. */
export function Setup() {
  const { host, error, retry } = useHost()
  if (error) return <div className="mx-auto max-w-lg px-5 py-16"><LoadError message={error} onRetry={retry} /></div>
  if (host === undefined) return <div className="min-h-svh" aria-busy="true" />
  if (host === null) return <Navigate to="/login" replace />
  if (host.setupComplete) return <Navigate to="/app" replace />
  return <SetupForm host={host} />
}

function SetupForm({ host }: { host: HostAccount }) {
  const navigate = useNavigate()
  const [steps] = useState(() => ['Link', 'Hours', 'Meeting', ...(googleClientId() ? ['Google'] : [])])
  const [home, setHome] = useState<object>({}) // what My Home should say after this
  const [placed, setPlaced] = useState(false)
  const [step, setStep] = useState(0)
  // Start from what the host already has (a returning host who left mid-setup).
  const [name, setName] = useState(host.profile.name)
  const [typedHandle, setTypedHandle] = useState<string | null>(host.profile.handle || null)
  const [checked, setChecked] = useState<{ handle: string; free: boolean; error?: string } | null>(null)
  const [tries, setTries] = useState(0)
  const [tz, setTz] = useState(host.profile.timeZone)
  const [tzOpen, setTzOpen] = useState(false)
  const [weekly, setWeekly] = useState<WeeklyHours[]>([1, 2, 3, 4, 5].map((weekday) => ({ weekday, start: '09:00', end: '17:00' })))
  const [title, setTitle] = useState('Intro call')
  const [duration, setDuration] = useState(30)
  const [meeting, setMeeting] = useState(GOOGLE_MEET)
  const [link, setLink] = useState('')
  const [template, setTemplate] = useState<MeetingTemplate>()
  const addresses = (useSchema() ?? 0) >= 15
  const [address, setAddress] = useState('')
  const [missing, setMissing] = useState(false)
  const addressField = useRef<HTMLTextAreaElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)

  // The link name follows the person's name until they type their own.
  const handle = typedHandle ?? slugify(name)
  const problem = handle ? handleProblem(handle) : null
  const handleState: 'idle' | 'checking' | 'free' | 'taken' | 'error' =
    !handle || problem ? 'idle' : checked?.handle === handle ? (checked.error ? 'error' : checked.free ? 'free' : 'taken') : 'checking'

  // Live availability check, debounced; only the async result is stored.
  useEffect(() => {
    if (!handle || problem) return
    const t = window.setTimeout(async () => {
      try {
        setChecked({ handle, free: await getStore().isHandleAvailable(handle) })
      } catch (e) {
        setChecked({ handle, free: false, error: messageOf(e) }) // offline etc.: say so, offer a re-check
      }
    }, 300)
    return () => window.clearTimeout(t)
  }, [handle, problem, tries])

  useEffect(() => { heading.current?.focus() }, [step])

  const canNext = [
    name.trim().length >= 2 && handleState === 'free',
    !badHours(weekly),
    title.trim().length > 0 && (!usesOwnLink(meeting) || goodJoinLink(link.trim())),
  ][step]

  async function finish() {
    const where = addresses && meeting === IN_PERSON ? address.trim() : null
    if (where === '') { setMissing(true); addressField.current?.focus(); return }
    const joinLink = usesOwnLink(meeting) ? link.trim() : null
    setSaving(true)
    setError(null)
    try {
      const { eventTypes } = await getStore().completeSetup({ name, handle, timeZone: tz, weekly: sortHours(weekly), firstEvent: { title, durationMin: duration, meeting: joinLink ? linkPlace(joinLink) : meeting } })
      track('setup_completed', { days_per_week: new Set(weekly.map((w) => w.weekday)).size, duration_min: duration, src: hostSource() })
      // All else is a second save: if it fails, the booking link still works, and My Home says what is missing.
      const first = eventTypes.filter((e) => e.title === title.trim()).at(-1)
      const kept = template && Object.fromEntries((['minNoticeMin', 'bufferAfterMin', 'description'] as const).flatMap((k) => (template[k] ? [[k, template[k]]] : [])))
      const more = { ...kept, ...(where ? { address: where } : joinLink ? { joinLink } : {}) }
      const saved = !Object.keys(more).length || await getStore().saveEventType({ ...first!, ...more }).catch(() => null)
      const unsaved = [where && 'address', joinLink && 'meeting link', template && 'notice and break'].filter(Boolean)
      const state = { welcome: true, ...(saved ? {} : { unsaved }) }
      if (steps.length < 4) return navigate('/app', { replace: true, state })
      setHome(state)
      setPlaced(!!saved && !!(where || joinLink))
      setStep(3)
      setSaving(false)
    } catch (e) {
      setSaving(false)
      setError(e instanceof AvasaraError ? e.message : 'Something went wrong. Try again.')
      if (e instanceof AvasaraError && e.code === 'AVA-2004') { setStep(0); setChecked({ handle, free: false }) }
    }
  }

  const linkPreview = linkFor(handle || 'yourname').replace(/^https?:\/\//, '')

  return (
    <div className="flex min-h-svh flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-xl flex-1 px-[clamp(16px,4vw,32px)] py-8 md:py-12">
        {/* Progress */}
        <ol className={cn('mb-8 grid gap-2', steps.length === 4 ? 'grid-cols-4' : 'grid-cols-3')} aria-label="Setup progress">
          {steps.map((s, i) => (
            <li key={s} aria-current={i === step ? 'step' : undefined}>
              <div className={cn('h-1.5 rounded-full transition-colors duration-300', i <= step ? 'bg-accent-ink' : 'bg-line-strong')} />
              <p className={cn('mt-2 text-[12.5px]', i === step ? 'font-semibold text-ink' : 'text-muted-foreground')}>
                {i < step ? <Check className="mr-1 inline size-3.5" aria-hidden="true" /> : null}{s}
              </p>
            </li>
          ))}
        </ol>

        <div key={step} className="enter rounded-2xl border border-line bg-surface p-4 sm:p-7">
          {step === 0 && (
            <>
              <h1 ref={heading} tabIndex={-1} className="text-2xl outline-none">Create your link</h1>
              <p className="mt-1 text-[14.5px] text-muted-foreground">This is what you'll share. People open it to book you.</p>
              <p className="mt-2 text-[13.5px]">Only here to see meetings you booked? <Link to="/attending" className="font-medium underline underline-offset-2">No link needed, go to I’m attending</Link></p>
              <div className="mt-6 grid gap-5">
                <div>
                  <label htmlFor="s-name" className="mb-1.5 block text-[14px] font-medium">Your name</label>
                  <Input id="s-name" maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder={PLACEHOLDER.hostName} />
                </div>
                <div>
                  <label htmlFor="s-handle" className="mb-1.5 block text-[14px] font-medium">Link name</label>
                  <div className="flex items-center rounded-lg border border-input bg-surface focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent-ink">
                    <span className="truncate pl-3 text-[14px] text-muted-foreground">…/u/</span>
                    <input
                      id="s-handle"
                      maxLength={30}
                      value={handle}
                      onChange={(e) => setTypedHandle(e.target.value.toLowerCase().replace(/\s+/g, '-'))}
                      aria-describedby="s-handle-msg"
                      aria-invalid={!!problem || handleState === 'taken'}
                      className="h-11 min-w-0 flex-1 bg-transparent px-1 text-base outline-none"
                      placeholder={PLACEHOLDER.handle}
                      autoCapitalize="none"
                      spellCheck={false}
                    />
                  </div>
                  <p id="s-handle-msg" aria-live="polite" className={cn('mt-1.5 flex items-center gap-1.5 text-[13px]', problem || handleState === 'taken' || handleState === 'error' ? 'text-danger' : handleState === 'free' ? 'text-success' : 'text-muted-foreground')}>
                    {problem ?? (handleState === 'checking' ? <><Loader2 className="size-3.5 animate-spin" aria-hidden="true" />Checking…</>
                      : handleState === 'taken' ? 'That link name is taken. Try another.'
                      : handleState === 'error' ? <>{checked?.error} <button type="button" className="font-medium text-accent-ink underline" onClick={() => setTries((n) => n + 1)}>Check again</button></>
                      : handleState === 'free' ? <><Check className="size-3.5" aria-hidden="true" />Available</>
                      : 'Small letters, numbers and hyphens.')}
                  </p>
                </div>
                <div className="rounded-xl border border-gold bg-paper px-3 py-2.5 text-[14px]">
                  <span className="text-muted-foreground">Your link: </span>
                  <span className="break-all font-medium">{linkPreview}</span>
                </div>
                <p className="flex flex-wrap items-center gap-x-2 text-[13.5px] text-muted-foreground">
                  <Globe className="size-4" strokeWidth={1.5} aria-hidden="true" />
                  Your time zone: <span className="text-ink">{tz && zoneLongName(tz)}</span>
                  <button type="button" onClick={() => setTzOpen(true)} aria-label="Change time zone" className="tap font-medium text-accent-ink hover:underline">Change</button>
                </p>
              </div>
              {tzOpen && (
                <Suspense fallback={null}>
                  <TimeZonePicker open={tzOpen} onOpenChange={setTzOpen} value={tz} onChange={setTz} />
                </Suspense>
              )}
            </>
          )}

          {step === 1 && (
            <>
              <h1 ref={heading} tabIndex={-1} className="text-2xl outline-none">When can people book you?</h1>
              <p className="mt-1 mb-5 text-[14.5px] text-muted-foreground">Pick a preset or set each day. You can change this any time.</p>
              <HoursEditor value={weekly} onChange={setWeekly} />
              {weekly.length === 0 && <p className="mt-3 text-[13px] text-danger">Choose at least one day.</p>}
            </>
          )}

          {step === 2 && (
            <>
              <h1 ref={heading} tabIndex={-1} className="text-2xl outline-none">Your first meeting</h1>
              <p className="mt-1 text-[14.5px] text-muted-foreground">You can add more types later, like a longer paid session.</p>
              <div className="mt-6 grid gap-5">
                <div>
                  <TemplateChips onPick={(t) => { setTemplate(t); setTitle(t.title); setDuration(t.durationMin); setMeeting(t.meeting) }} />
                  <p role="status" className="mt-2 text-[13.5px] text-muted-foreground empty:hidden">{template && includes(template) && `${includes(template)} Change it later in Meetings.`}</p>
                </div>
                <div>
                  <label htmlFor="s-title" className="mb-1.5 block text-[14px] font-medium">Meeting name</label>
                  <Input id="s-title" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={PLACEHOLDER.meetingTitle} />
                </div>
                <fieldset>
                  <legend className="mb-2 text-[14px] font-medium">Length</legend>
                  <div className="flex flex-wrap gap-2">
                    {DURATIONS.map((d) => (
                      <button key={d} type="button" aria-pressed={d === duration} onClick={() => setDuration(d)}
                        className={cn('tabular rounded-full border px-4 py-1.5 pointer-coarse:py-2.5 text-[14px] transition-colors', d === duration ? 'border-accent-ink bg-action-tint font-semibold' : 'border-line-strong hover:border-gold')}>
                        {d} min
                      </button>
                    ))}
                  </div>
                </fieldset>
                <MeetingPlace meeting={meeting} onMeeting={setMeeting} link={link} onLink={setLink}
                  address={addresses ? { value: address, onChange: setAddress, missing: missing && !address.trim(), field: addressField } : undefined} />
              </div>
            </>
          )}

          {step === 3 && <ConnectStep meeting={meeting} placed={placed} heading={heading} onDone={(connected) => navigate('/app', { replace: true, state: { ...home, ...(connected ? { connected } : {}) } })} />}

          {error && <p role="alert" className="mt-5 rounded-xl border border-danger/40 bg-danger-tint px-3 py-2.5 text-[14px] text-danger">{error}</p>}

          {step < 3 && <div className="mt-7 flex items-center justify-between gap-3">
            {step > 0 ? (
              <Button variant="ghost" onClick={() => setStep(step - 1)} disabled={saving}><ArrowLeft className="size-4" aria-hidden="true" />Back</Button>
            ) : <span />}
            {step < 2 ? (
              <Button variant="action" size="lg" disabled={!canNext} onClick={() => setStep(step + 1)}>
                Next <ArrowRight className="size-4" aria-hidden="true" />
              </Button>
            ) : (
              <Button variant="action" size="lg" disabled={!canNext || saving} aria-busy={saving} onClick={finish}>
                {saving ? 'Creating your link…' : 'Create my link'}
              </Button>
            )}
          </div>}
        </div>
      </main>
    </div>
  )
}
