import { useState } from 'react'
import { ArrowLeft, ExternalLink } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ApiKeys } from '@/components/host/ApiKeys'
import { CopyBox } from '@/components/host/CopyBox'
import { useHostArea } from '@/hooks/useHostArea'
import { embedCode } from '@/lib/embed'
import { track } from '@/lib/analytics'
import { cn } from '@/lib/utils'

/** "Website and API": put the booking page on a website, and make keys for the API. */
export function Connect() {
  const { host } = useHostArea()
  const [kind, setKind] = useState<'inline' | 'popup'>('inline')
  const code = embedCode(window.location.origin, host.profile.handle)[kind]
  return (
    <div className="enter">
      <Link to="/app" className="tap inline-flex items-center gap-1 text-[13.5px]"><ArrowLeft className="size-4" aria-hidden="true" />My link</Link>
      <h1 className="mt-2 text-3xl">Website and API</h1>
      <p className="mt-1 text-[14.5px] text-muted-foreground">Let people book you without leaving your website, or connect your own programs.</p>

      <section aria-labelledby="h-embed" className="mt-6 rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <h2 id="h-embed" className="font-sans text-[16px] font-semibold">On your website</h2>
        <div role="group" aria-label="How it looks" className="mt-3 flex flex-wrap gap-2">
          {([['inline', 'Inside the page'], ['popup', 'Button with a pop-up']] as const).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={cn('rounded-full border px-3.5 py-1.5 text-[14px] transition-colors pointer-coarse:py-2.5', kind === k ? 'border-accent-ink bg-action-tint font-semibold' : 'border-line-strong hover:border-gold')}>{label}</button>
          ))}
        </div>
        <ol className="mt-4 grid list-decimal gap-1.5 pl-5 text-[14px]">
          <li>Copy this code.</li>
          <li>In your website editor, add a block called “Custom HTML”, “Embed” or “Code”.</li>
          <li>Paste it there and publish.</li>
        </ol>
        <div className="mt-3"><CopyBox text={code} label="website code" onCopy={() => track('link_shared', { via: 'copy' })} /></div>
        <p className="mt-3 text-[13.5px] text-muted-foreground">It shows the same times and rules as your link, and Insights counts these bookings as “Your website”.</p>
        <a href={`/embed/${host.profile.handle}`} target="_blank" rel="noopener" className="tap mt-2 inline-flex items-center gap-1.5 text-[14px] font-medium"><ExternalLink className="size-4" aria-hidden="true" />See how it looks</a>
      </section>
      <ApiKeys />
    </div>
  )
}
