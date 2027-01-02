// "I'm attending" for people who only book others: needs a sign-in, never a booking link of their own.
import { useMemo } from 'react'
import { LogOut } from 'lucide-react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { AttendingList } from '@/components/host/AttendingList'
import { LoadError } from '@/components/layout/LoadError'
import { PageLoading } from '@/components/layout/PageLoading'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { Button } from '@/components/ui/button'
import { GuestStoreContext, type GuestStore } from '@/data/guest-store'
import { getStore, type DataStore } from '@/data/store'
import { useHost } from '@/hooks/useHost'
import { ManageBooking } from './ManageBooking'

export function Attending() {
  const { host, error, retry } = useHost()
  const navigate = useNavigate()
  if (error) return <div className="mx-auto max-w-lg px-5 py-16"><LoadError message={error} onRetry={retry} /></div>
  if (host === undefined) return <PageLoading label="Opening your meetings…" />
  if (host === null) return <Navigate to="/login?next=attending" replace />
  // Hosts have the same list inside their dashboard.
  if (host.setupComplete) return <Navigate to="/app/bookings?show=attending" replace />
  return (
    <div className="min-h-svh">
      <SiteHeader>
        <Button variant="ghost" onClick={async () => { try { await getStore().signOut() } finally { navigate('/', { replace: true }) } }}><LogOut className="size-4 max-sm:hidden" aria-hidden="true" />Sign out</Button>
      </SiteHeader>
      <main className="enter mx-auto w-full max-w-2xl px-[clamp(16px,4vw,32px)] py-8">
        <h1 className="text-3xl">Meetings you’re attending</h1>
        <p className="mt-1 text-[14.5px] text-muted-foreground">Times you booked with other people.</p>
        <AttendingList />
        <p className="mt-8 border-t border-line pt-5 text-[14px]">Would you like people to book you, too? <Link to="/setup" className="font-medium">Create your own link</Link></p>
      </main>
    </div>
  )
}

/** One of those meetings: the guest's private page, opened by the account instead of the private link. */
export function AttendingOne() {
  const value = useMemo<GuestStore>(() => {
    const s = getStore()
    const asMe: Pick<DataStore, 'kind' | 'getFreeSlots' | 'getGuestBooking' | 'guestCancel' | 'guestReschedule'> = {
      kind: s.kind,
      getFreeSlots: (q) => s.getFreeSlots(q),
      getGuestBooking: (id) => s.attendingBooking(id),
      guestCancel: (id, _token, cantCome) => s.cancelAttending(id, cantCome),
      guestReschedule: (id, _token, start) => s.moveAttending(id, start),
    }
    return { store: asMe as DataStore, base: '', signedIn: true }
  }, [])
  return <GuestStoreContext.Provider value={value}><ManageBooking /></GuestStoreContext.Provider>
}
