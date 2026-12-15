import { useMemo, useState } from 'react'
import { Check, ChevronDown, Code, Copy, Download } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { shareTexts } from '@/lib/host-messages'
import { qrMatrix, qrPath } from '@/lib/qr'
import { tagged } from '@/lib/source'
import { track } from '@/lib/analytics'
import { cn } from '@/lib/utils'

/** Under the link on Home: a QR code to print, and texts to paste into WhatsApp, bios and signatures. */
export function ShareKit({ url, name, handle }: { url: string; name: string; handle: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="mt-4 border-t border-line pt-3">
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="tap flex items-center gap-1 text-[14px] font-medium text-accent-ink">
        QR code and ready texts <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>
      <Link to="/app/connect" className="tap inline-flex items-center gap-1.5 text-[14px] font-medium"><Code className="size-4" aria-hidden="true" />Put it on your website</Link>
      </div>
      {open && <Kit url={url} name={name} handle={handle} />}
    </div>
  )
}

function Kit({ url, name, handle }: { url: string; name: string; handle: string }) {
  const [copied, setCopied] = useState<string | null>(null)
  const { d, size } = useMemo(() => qrPath(qrMatrix(tagged(url, 'qr'))), [url])

  async function copy(where: string, text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(where)
      window.setTimeout(() => setCopied(null), 2000)
      track('link_shared', { via: 'copy' })
    } catch {
      window.prompt('Copy:', text)
    }
  }

  /** A large PNG, sharp enough to print. */
  function download() {
    const px = 24
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size * px
    const g = canvas.getContext('2d')!
    g.fillStyle = 'white'
    g.fillRect(0, 0, canvas.width, canvas.height)
    g.scale(px, px)
    g.fillStyle = 'black'
    g.fill(new Path2D(d))
    Object.assign(document.createElement('a'), { href: canvas.toDataURL('image/png'), download: `avasara-${handle}-qr.png` }).click()
  }

  return (
    <div className="enter mt-3 grid gap-5 sm:grid-cols-[168px_1fr]">
      <div>
        {/* Black on white in both themes: scanners need the contrast. */}
        <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label="QR code of your booking link" shapeRendering="crispEdges" className="w-full max-w-[168px] rounded-lg border border-line">
          <path fill="white" d={`M0 0h${size}v${size}h-${size}z`} />
          <path fill="black" d={d} />
        </svg>
        <Button variant="outline" className="mt-2" onClick={download}><Download className="size-4" aria-hidden="true" />Download</Button>
        <p className="mt-1.5 text-[13px] text-muted-foreground">For a poster, desk or card.</p>
      </div>
      <ul className="grid min-w-0 content-start gap-3">
        {shareTexts(name, url).map((t) => (
          <li key={t.where} className="min-w-0 rounded-xl border border-line p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 text-[14px] font-semibold">{t.where}</p>
              <Button variant="ghost" className="-my-1.5 shrink-0" onClick={() => copy(t.where, t.text)} aria-label={`Copy text for ${t.where}`}>
                {copied === t.where ? <><Check className="size-4" aria-hidden="true" />Copied</> : <><Copy className="size-4" aria-hidden="true" />Copy</>}
              </Button>
            </div>
            <p className="mt-1 text-[13.5px] break-words whitespace-pre-line">{t.text}</p>
            <p className="mt-1 text-[12.5px] text-muted-foreground">{t.hint}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}
