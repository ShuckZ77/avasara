import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { LogoMark } from '@/components/brand/Logo'
import { useGuestStore } from '@/data/guest-store'

/** Around a guest's own booking: one narrow column and a quiet footer. */
export function GuestShell({ children }: { children: ReactNode }) {
  const { signedIn } = useGuestStore()
  return (
    <div className="flex min-h-svh flex-col">
      <main className="mx-auto w-full max-w-lg flex-1 px-[clamp(16px,4vw,32px)] py-10">
        {signedIn && <Link to="/attending" className="tap mb-4 inline-flex items-center gap-1 text-[13.5px]"><ArrowLeft className="size-4" aria-hidden="true" />I’m attending</Link>}
        {children}
      </main>
      <p className="pb-8 text-center text-[13px]">
        <Link to="/" className="tap inline-flex items-center gap-2 text-muted-foreground no-underline hover:text-accent-ink">
          <LogoMark className="size-5 rounded-md text-[12px]" /> Booked with Avasara
        </Link>
      </p>
    </div>
  )
}
