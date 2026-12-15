import { useState } from 'react'
import { cn } from '@/lib/utils'

/** The host's description of a meeting. Long ones start at three lines, so the times stay near the top on phones. */
export function MeetingAbout({ text, className }: { text?: string; className?: string }) {
  const [open, setOpen] = useState(false)
  const about = text?.trim()
  if (!about) return null
  const long = about.length > 150 || about.split('\n').length > 3
  return (
    <div className={cn('text-[14px] text-muted-foreground', className)}>
      <p className={cn('break-words', long && !open ? 'line-clamp-3' : 'whitespace-pre-line')}>{about}</p>
      {long && <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="tap mt-1 text-[13px] font-medium text-accent-ink">{open ? 'Show less' : 'Show more'}</button>}
    </div>
  )
}
