import { Suspense } from 'react'
import { CalendarDays, ChartColumn, Clock, House, LogOut, UserRound, Video } from 'lucide-react'
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { getStore } from '@/data/store'
import { useHost } from '@/hooks/useHost'
import { HostAreaContext } from '@/hooks/useHostArea'
import { forgetDevice } from '@/lib/push'
import { cn } from '@/lib/utils'
import { LoadError } from '@/components/layout/LoadError'
import { Tip } from '@/components/ui/tip'
import { PageLoading } from '@/components/layout/PageLoading'

const NAV = [
  { to: '/app', label: 'My Home', Icon: House, end: true },
  { to: '/app/bookings', label: 'Bookings', Icon: CalendarDays },
  { to: '/app/meetings', label: 'Meetings', Icon: Video },
  { to: '/app/hours', label: 'Hours', Icon: Clock },
  { to: '/app/insights', label: 'Insights', Icon: ChartColumn },
  { to: '/app/profile', label: 'Profile', Icon: UserRound },
]

/** Layout + guard for every host page: signed in and set up, with the host menu. */
export function HostShell() {
  const { host, setHost, error, retry } = useHost()
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  if (host === undefined) return <PageLoading label="Opening your dashboard…" />
  if (error) return <div className="mx-auto max-w-lg px-5 py-16"><h1 className="mb-4 text-2xl">Can't open your dashboard</h1><LoadError message={error} onRetry={retry} /></div>
  if (host === null) return <Navigate to="/login" replace state={{ from: pathname + search }} /> // back here after signing in: an alert opens one booking
  if (!host.setupComplete) return <Navigate to="/setup" replace />

  async function signOut() {
    try {
      await forgetDevice(getStore().push) // a shared phone must not go on showing guests' names
      await getStore().signOut()
    } finally {
      navigate('/', { replace: true }) // the store always clears this browser's session, even offline
    }
  }

  return (
    <div className="min-h-svh">
      <SiteHeader>
        <Tip text="Sign out on this device. Your booking link keeps working."><Button variant="ghost" onClick={signOut}><LogOut className="size-4 max-sm:hidden" aria-hidden="true" />Sign out</Button></Tip>
      </SiteHeader>
      <div className="mx-auto grid max-w-6xl gap-6 px-[clamp(16px,4vw,40px)] py-6 md:grid-cols-[190px_1fr] md:py-10">
        <nav aria-label="Host menu" className="-mx-2 flex justify-between md:mx-0 md:flex-col md:justify-start md:gap-1">
          {NAV.map(({ to, label, Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => cn(
                'flex flex-col items-center justify-center gap-0.5 rounded-[10px] px-0.5 py-1.5 min-[360px]:px-1 text-[14px] text-ink no-underline transition-colors md:flex-row md:justify-start md:gap-2 md:px-3 md:py-2',
                isActive ? 'bg-action-tint font-semibold' : 'text-muted-foreground hover:bg-muted hover:text-ink',
              )}
            >
              <Icon className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
              <span className="max-md:text-center max-md:text-[12px]">{label}</span>
            </NavLink>
          ))}
        </nav>
        <main className="min-w-0">
          <HostAreaContext.Provider value={{ host, setHost }}>
            {/* Switching tabs keeps the header and menu; only the page area waits (quietly). */}
            <Suspense fallback={<div aria-busy="true" className="loading-in h-40 rounded-2xl bg-muted/60" />}>
              <Outlet />
            </Suspense>
          </HostAreaContext.Provider>
        </main>
      </div>
    </div>
  )
}

