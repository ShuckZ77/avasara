import { Suspense, lazy, useEffect, useRef } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { track } from '@/lib/analytics'
// Each page is its own chunk: a guest opening a booking link downloads only the booking page.
const Landing = lazy(() => import('@/pages/Landing').then((m) => ({ default: m.Landing })))
const Login = lazy(() => import('@/pages/Login').then((m) => ({ default: m.Login })))
const Dashboard = lazy(() => import('@/pages/Dashboard').then((m) => ({ default: m.Dashboard })))
const BookingPage = lazy(() => import('@/pages/BookingPage').then((m) => ({ default: m.BookingPage })))
const DemoBooking = lazy(() => import('@/pages/Demo').then((m) => ({ default: m.DemoBooking })))
const DemoManage = lazy(() => import('@/pages/Demo').then((m) => ({ default: m.DemoManage })))
const NotFound = lazy(() => import('@/pages/NotFound').then((m) => ({ default: m.NotFound })))
const HostShell = lazy(() => import('@/components/host/HostShell').then((m) => ({ default: m.HostShell })))
const Bookings = lazy(() => import('@/pages/host/Bookings').then((m) => ({ default: m.Bookings })))
const Meetings = lazy(() => import('@/pages/host/Meetings').then((m) => ({ default: m.Meetings })))
const Hours = lazy(() => import('@/pages/host/Hours').then((m) => ({ default: m.Hours })))
const Profile = lazy(() => import('@/pages/host/Profile').then((m) => ({ default: m.Profile })))
const Setup = lazy(() => import('@/pages/host/Setup').then((m) => ({ default: m.Setup })))
const Database = lazy(() => import('@/pages/Database').then((m) => ({ default: m.Database })))
const ManageBooking = lazy(() => import('@/pages/ManageBooking').then((m) => ({ default: m.ManageBooking })))
const Privacy = lazy(() => import('@/pages/legal/Privacy').then((m) => ({ default: m.Privacy })))
const Terms = lazy(() => import('@/pages/legal/Terms').then((m) => ({ default: m.Terms })))
const Stats = lazy(() => import('@/pages/Stats').then((m) => ({ default: m.Stats })))

/** Start each new page at the top, unless the link asks to scroll to a section. */
function ScrollToTop() {
  const { pathname, state } = useLocation()
  useEffect(() => {
    if (!(state as { scrollTo?: string } | null)?.scrollTo) window.scrollTo(0, 0)
  }, [pathname, state])
  return null
}

const KNOWN = ['/', '/login', '/app', '/setup', '/stats', '/db', '/privacy', '/terms', '/demo']
/** Route pattern only: never the handle or anything a person typed. */
// Never record the guest's secret token: /b/<id>/<token> becomes /b/:id.
const routePattern = (p: string) => (KNOWN.includes(p) ? p : p.startsWith('/u/') ? '/u/:handle' : p.startsWith('/b/') ? '/b/:id' : p.startsWith('/demo/b/') ? '/demo/b/:id' : p.startsWith('/app/') ? p : '404')

function PageViews() {
  const { key, pathname } = useLocation()
  const last = useRef<string | null>(null)
  useEffect(() => {
    // One event per navigation, even when React runs effects twice in development.
    if (last.current === key) return
    last.current = key
    track('page_viewed', { path: routePattern(pathname) })
  }, [key, pathname])
  return null
}

export function App() {
  return (
    <>
      <ScrollToTop />
      <PageViews />
      {/* Plain paper while a page chunk loads (usually instant; no spinner on guest pages). */}
      <Suspense fallback={<div className="min-h-svh" aria-busy="true" />}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/app" element={<HostShell />}>
          <Route index element={<Dashboard />} />
          <Route path="bookings" element={<Bookings />} />
          <Route path="meetings" element={<Meetings />} />
          <Route path="hours" element={<Hours />} />
          <Route path="profile" element={<Profile />} />
        </Route>
        <Route path="/setup" element={<Setup />} />
        <Route path="/u/:handle" element={<BookingPage />} />
        <Route path="/b/:id/:token" element={<ManageBooking />} />
        <Route path="/b/:id" element={<ManageBooking />} />
        {/* Demo: sample data in the visitor's browser, in every mode. */}
        <Route path="/demo" element={<DemoBooking />} />
        <Route path="/demo/b/:id/:token" element={<DemoManage />} />
        <Route path="/demo/b/:id" element={<DemoManage />} />
        <Route path="/stats" element={<Stats />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        {/* Developer tool: shows raw local data (guest details), so never in production builds. */}
        {import.meta.env.DEV && <Route path="/db" element={<Database />} />}
        <Route path="*" element={<NotFound />} />
      </Routes>
      </Suspense>
    </>
  )
}
