import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { framed } from '@/lib/embed'
import { appUrl } from '@/lib/routing'
import { cn } from '@/lib/utils'

/** A plain link, so it also works on a page that crashed. Inside someone's website it opens a new tab. */
export const HelpLink = () => <a href={appUrl('/status', '')} target={framed() ? '_blank' : undefined}>Help and status</a>

let retriedAt = 0 // most screens draw this box anew after each try

/** "Couldn't load" box with a retry, for any screen whose data failed to arrive (never a blank or endless skeleton). */
export function LoadError({ message, onRetry, className }: { message: string; onRetry: () => void; className?: string }) {
  const [again] = useState(() => Date.now() - retriedAt < 60_000)
  return (
    <div role="alert" className={cn('rounded-xl border border-line bg-action-tint/60 p-4 text-[14px]', className)}>
      <p>{message}</p>
      <Button variant="outline" size="sm" className="mt-3" onClick={() => { retriedAt = Date.now(); onRetry() }}>Try again</Button>
      {again && <span className="ml-4 text-[14px]"><HelpLink /></span>}
    </div>
  )
}
