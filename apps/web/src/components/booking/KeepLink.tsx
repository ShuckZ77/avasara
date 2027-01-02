import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { guestPaths, useGuestStore } from '@/data/guest-store'
import type { BookingReceipt } from '@/data/store'
import { FIX_MINUTES } from '@core/changes.ts'
import { shortWhen } from '@/lib/change-limit'
import { timeFormatter } from '@/lib/format'
import { manageLinkFor } from '@/lib/links'

/** On the confirmation: the guest's private link, to move or cancel later. */
export function KeepLink({ receipt, tz }: { receipt: BookingReceipt; tz: string }) {
  const { store, base, embed } = useGuestStore()
  const [copied, setCopied] = useState(false)
  const until = receipt.changeUntil
  const [soon] = useState(() => !!until && until.getTime() - Date.now() <= FIX_MINUTES * 60_000)
  const link = manageLinkFor(receipt.id, receipt.cancelToken, base)
  return (
    <div className="mx-auto mt-6 max-w-md rounded-xl border border-gold bg-paper p-4 text-left">
      <p className="text-[14px] font-semibold">Need to change it?</p>
      <p className="mt-0.5 text-[13.5px] text-muted-foreground">Save your private link to reschedule or cancel.{until && (soon ? ` You can change it here until ${timeFormatter(tz).format(until)}.` : ` You can do this until ${shortWhen(until, tz)}.`)}{store.kind === 'local' ? " In the real app it's also in your email." : ''}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true) } catch { window.prompt('Copy your link:', link) } }}>
          {copied ? 'Copied' : 'Copy link'}
        </Button>
        <Button variant="ghost" asChild>
          <Link to={guestPaths(base).manage(receipt.id, receipt.cancelToken)} target={embed ? '_blank' : undefined} className="text-ink no-underline">Manage booking</Link>
        </Button>
      </div>
    </div>
  )
}
