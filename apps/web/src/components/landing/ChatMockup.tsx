import { LogoMark } from '@/components/brand/Logo'
import { DEMO_GUEST, DEMO_HOST } from '@/lib/personas'
import { shownLink } from '@/lib/links'

/** A generic chat thread showing a booking link being shared. No third-party branding. */
export function ChatMockup() {
  const chatLink = shownLink(DEMO_HOST.short.toLowerCase())
  return (
    <figure aria-label="Example: sharing your link in a chat" className="mx-auto w-full max-w-[300px] rounded-[28px] border border-line-strong bg-paper p-3">
      <div className="rounded-[20px] border border-line bg-surface p-3">
        <p className="mb-3 text-center text-[12px] text-muted-foreground">Today</p>
        <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-action-tint p-2.5 text-[13px] leading-snug">
          Hi {DEMO_GUEST.short}, pick any time that suits you here:
          <div className="mt-2 overflow-hidden rounded-xl border border-line bg-surface">
            <div className="flex items-center gap-2 border-b border-line p-2">
              <LogoMark className="size-6 rounded-md text-[12px]" />
              <div className="min-w-0">
                <p className="truncate text-[12px] font-semibold">Book a time with {DEMO_HOST.short}</p>
                <p className="truncate text-[12px] text-muted-foreground">Intro call · Session</p>
              </div>
            </div>
            <p className="truncate px-2 py-1.5 text-[12px] text-accent-ink">{chatLink.prefix}{chatLink.name}</p>
          </div>
          <p className="mt-1 text-right text-[12px] text-muted-foreground">10:02</p>
        </div>
        <div className="mt-2 max-w-[80%] rounded-2xl rounded-bl-sm border border-line bg-paper p-2.5 text-[13px] leading-snug">
          Done, booked Tuesday 10:30. Thanks!
          <p className="mt-1 text-right text-[12px] text-muted-foreground">10:04</p>
        </div>
      </div>
      <figcaption className="sr-only">{DEMO_HOST.short} sends a booking link in a chat; {DEMO_GUEST.short} books a time two minutes later.</figcaption>
    </figure>
  )
}
