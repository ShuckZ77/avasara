import { useState } from 'react'
import { CalendarDays, Check, Clock, Copy, ExternalLink, Info, LogOut, MessageCircle, Video } from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import type { HostAccount } from '@core/model.ts'
import { Button } from '@/components/ui/button'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { getStore } from '@/data/store'
import { useHost } from '@/hooks/useHost'
import { track } from '@/lib/analytics'
import { zoneLongName } from '@/lib/format'
import { linkFor } from '@/lib/links'

const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const fmt = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, 0, 1, h % 24, m)))
}

/** Host home: the link first (it is the product), then meeting types and hours at a glance. */
export function Dashboard() {
  const { host } = useHost()
  const navigate = useNavigate()
  const location = useLocation()
  const welcome = (location.state as { welcome?: boolean } | null)?.welcome

  if (host === undefined) return <div className="min-h-svh" aria-busy="true" />
  if (host === null) return <Navigate to="/login" replace />
  if (!host.setupComplete) return <Navigate to="/setup" replace />

  async function signOut() {
    await getStore().signOut()
    navigate('/', { replace: true })
  }

  return (
    <div className="min-h-svh">
      <SiteHeader>
        <Button variant="ghost" onClick={signOut}><LogOut className="size-4" aria-hidden="true" />Sign out</Button>
      </SiteHeader>
      <main className="mx-auto max-w-4xl px-[clamp(16px,4vw,40px)] py-8 md:py-12">
        {welcome ? (
          <div className="enter mb-6 flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-full bg-success-tint"><Check className="size-5 text-success" aria-hidden="true" /></span>
            <h1 className="text-3xl">Your link is ready</h1>
          </div>
        ) : (
          <h1 className="mb-6 text-3xl">Hi {host.profile.name.split(' ')[0]}</h1>
        )}

        <LinkCard host={host} />

        <div className="mt-8 grid gap-6 md:grid-cols-2">
          <section aria-labelledby="h-types" className="rounded-2xl border border-line bg-surface p-5">
            <h2 id="h-types" className="flex items-center gap-2 font-sans text-[16px] font-semibold"><Video className="size-4 text-accent-ink" aria-hidden="true" />Meeting types</h2>
            <ul className="mt-3 grid gap-2">
              {host.eventTypes.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2.5 text-[14px]">
                  <span className="font-medium">{e.title}</span>
                  <span className="tabular text-muted-foreground">{e.durationMin} min · {e.meeting}</span>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="h-hours" className="rounded-2xl border border-line bg-surface p-5">
            <h2 id="h-hours" className="flex items-center gap-2 font-sans text-[16px] font-semibold"><Clock className="size-4 text-accent-ink" aria-hidden="true" />Your hours</h2>
            <ul className="mt-3 grid gap-1.5 text-[14px]">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                const h = host.availability.weekly.filter((w) => w.weekday === d)
                return (
                  <li key={d} className="flex justify-between gap-3">
                    <span className="font-medium">{DAY_SHORT[d]}</span>
                    <span className="tabular text-muted-foreground">{h.length ? h.map((w) => `${fmt(w.start)}–${fmt(w.end)}`).join(', ') : 'Off'}</span>
                  </li>
                )
              })}
            </ul>
            <p className="mt-3 text-[13px] text-muted-foreground">Times in {zoneLongName(host.profile.timeZone)}</p>
          </section>
        </div>

        <section aria-labelledby="h-bookings" className="mt-6 rounded-2xl border border-dashed border-line-strong px-6 py-10 text-center">
          <CalendarDays className="mx-auto size-6 text-gold-ink" strokeWidth={1.5} aria-hidden="true" />
          <h2 id="h-bookings" className="mt-2 font-sans text-[16px] font-semibold">Bookings</h2>
          <p className="mt-1 text-sm text-muted-foreground">Share your link. When people book, their meetings show up here.</p>
        </section>
      </main>
    </div>
  )
}

function LinkCard({ host }: { host: HostAccount }) {
  const [copied, setCopied] = useState(false)
  const url = linkFor(host.profile.handle)
  const local = getStore().kind === 'local'
  // WhatsApp click-to-chat with prefilled text: https://faq.whatsapp.com/5913398998672934
  const wa = `https://wa.me/?text=${encodeURIComponent(`Book a time with me here: ${url}`)}`

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
      track('link_shared', { via: 'copy' })
    } catch {
      window.prompt('Copy your link:', url)
    }
  }

  return (
    <section aria-labelledby="h-link" className="rounded-2xl border-2 border-gold bg-surface p-5 sm:p-6">
      <h2 id="h-link" className="font-sans text-[13px] font-semibold tracking-[0.12em] text-gold-ink uppercase">Your booking link</h2>
      <p className="mt-2 break-all text-lg font-medium sm:text-xl">{url}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="action" onClick={copy} aria-live="polite">
          {copied ? <><Check className="size-4" aria-hidden="true" />Copied</> : <><Copy className="size-4" aria-hidden="true" />Copy link</>}
        </Button>
        <Button variant="outline" asChild>
          <a href={wa} target="_blank" rel="noopener noreferrer" onClick={() => track('link_shared', { via: 'whatsapp' })} className="text-ink no-underline">
            <MessageCircle className="size-4" aria-hidden="true" />Share on WhatsApp
          </a>
        </Button>
        <Button variant="outline" asChild>
          <Link to={`/u/${host.profile.handle}`} onClick={() => track('link_shared', { via: 'open' })} className="text-ink no-underline">
            <ExternalLink className="size-4" aria-hidden="true" />Open
          </Link>
        </Button>
      </div>
      {local && (
        <p className="mt-4 flex items-start gap-2 text-[13px] text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0 text-accent-ink" strokeWidth={1.5} aria-hidden="true" />
          <span>Local mode: this link works in this browser only. Once accounts are connected, it works for everyone.{import.meta.env.DEV && <> <Link to="/db" className="font-medium">See the local database</Link></>}</span>
        </p>
      )}
    </section>
  )
}
