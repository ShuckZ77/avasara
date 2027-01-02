import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { guestPaths, useGuestStore } from '@/data/guest-store'
import type { BookingReceipt } from '@/data/store'
import { manageLinkFor } from '@/lib/links'

/** On the confirmation: the guest's private link, to move or cancel later. */
export function KeepLink({ receipt }: { receipt: BookingReceipt }) {
  const { store, base, embed } = useGuestStore()
  const [copied, setCopied] = useState(false)
  const link = manageLinkFor(receipt.id, receipt.cancelToken, base)
  return (
    <div className="mx-auto mt-6 max-w-md rounded-xl border border-gold bg-paper p-4 text-left">
      <p className="text-[14px] font-semibold">Need to change it?</p>
      <p className="mt-0.5 text-[13.5px] text-muted-foreground">Save your private link to reschedule or cancel.{store.kind === 'local' ? " In the real app it's also in your email." : ''}</p>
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
