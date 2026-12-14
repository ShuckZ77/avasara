import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** "Couldn't load" box with a retry, for any screen whose data failed to arrive (never a blank or endless skeleton). */
export function LoadError({ message, onRetry, className }: { message: string; onRetry: () => void; className?: string }) {
  return (
    <div role="alert" className={cn('rounded-xl border border-line bg-action-tint/60 p-4 text-[14px]', className)}>
      <p>{message}</p>
      <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>Try again</Button>
    </div>
  )
}
