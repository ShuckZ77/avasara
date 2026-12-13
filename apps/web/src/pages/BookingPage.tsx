import { useParams } from 'react-router-dom'
import { LogoMark } from '@/components/Logo'

export function BookingPage() {
  const { handle = '' } = useParams()

  return (
    <div className="min-h-svh">
      <main className="mx-auto max-w-[420px] px-5 py-10">
        <div className="flex items-center gap-3">
          <span className="grid size-12 place-items-center rounded-full bg-saffron-tint font-semibold uppercase">
            {handle.slice(0, 2)}
          </span>
          <div>
            <h1 className="text-2xl">@{handle}</h1>
            <p className="text-sm text-muted-foreground">Booking page</p>
          </div>
        </div>
        <div className="mt-8 rounded-2xl border border-line bg-surface p-5">
          <h2 className="text-lg">Pick a time</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Available times appear here once this host has set up their hours.
          </p>
        </div>
        <p className="mt-10 flex items-center justify-center gap-2 text-[13px] text-muted-foreground">
          <LogoMark className="size-5 rounded-md text-[11px]" /> Booked with Avasara
        </p>
      </main>
    </div>
  )
}
