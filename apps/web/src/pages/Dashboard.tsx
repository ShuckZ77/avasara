import { CalendarDays, Clock, Link2, Settings } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { SiteHeader } from '@/components/layout/SiteHeader'

const nav = [
  { label: 'Bookings', icon: CalendarDays, on: true },
  { label: 'Event types', icon: Clock, on: false },
  { label: 'Your link', icon: Link2, on: false },
  { label: 'Settings', icon: Settings, on: false },
]

export function Dashboard() {
  return (
    <div className="min-h-svh">
      <SiteHeader>
        <Button variant="ghost" asChild>
          <Link to="/" className="text-ink no-underline">Sign out</Link>
        </Button>
      </SiteHeader>
      <div className="mx-auto grid max-w-5xl gap-8 px-5 py-8 md:grid-cols-[200px_1fr]">
        <nav aria-label="Dashboard" className="grid grid-cols-2 gap-1 md:flex md:flex-col">
          {nav.map(({ label, icon: Icon, on }) => (
            <span
              key={label}
              aria-current={on ? 'page' : undefined}
              className={
                'flex shrink-0 items-center gap-2 rounded-[10px] px-3 py-2 text-sm ' +
                (on ? 'bg-action-tint font-semibold' : 'text-muted-foreground')
              }
            >
              <Icon className="size-4" strokeWidth={1.5} />
              {label}
            </span>
          ))}
        </nav>
        <main>
          <h1 className="text-3xl">Bookings</h1>
          <div className="mt-6 rounded-2xl border border-dashed border-line-strong px-6 py-14 text-center">
            <p className="font-medium">No bookings yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Share your link and new bookings show up here.
            </p>
          </div>
        </main>
      </div>
    </div>
  )
}
