import { Suspense, lazy, useEffect, useRef } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { PageLoading } from '@/components/layout/PageLoading'
import { PageBoundary } from '@/components/layout/PageBoundary'
import { track } from '@/lib/analytics'
import { framed } from '@/lib/embed'
import { nextPages, pages, preloadWhenIdle } from '@/lib/preload'
import { applySeo, GUIDES } from '@/lib/seo'
import { hasSessionHint } from '@/lib/session-hint'
// Each page is its own chunk: a guest opening a booking link downloads only the booking page.
const Landing = lazy(() => pages.landing().then((m) => ({ default: m.Landing })))
const Login = lazy(() => pages.login().then((m) => ({ default: m.Login })))
const Dashboard = lazy(() => pages.dashboard().then((m) => ({ default: m.Dashboard })))
const BookingPage = lazy(() => pages.booking().then((m) => ({ default: m.BookingPage })))
const Embed = lazy(() => pages.embed().then((m) => ({ default: m.Embed })))
const DemoBooking = lazy(() => pages.demo().then((m) => ({ default: m.DemoBooking })))
const DemoManage = lazy(() => pages.demo().then((m) => ({ default: m.DemoManage })))
const NotFound = lazy(() => pages.notFound().then((m) => ({ default: m.NotFound })))
const HostShell = lazy(() => pages.hostShell().then((m) => ({ default: m.HostShell })))
const Bookings = lazy(() => pages.bookings().then((m) => ({ default: m.Bookings })))
const MoveBooking = lazy(() => pages.bookings().then((m) => ({ default: m.MoveBooking })))
const Meetings = lazy(() => pages.meetings().then((m) => ({ default: m.Meetings })))
const Hours = lazy(() => pages.hours().then((m) => ({ default: m.Hours })))
const Profile = lazy(() => pages.profile().then((m) => ({ default: m.Profile })))
const Connect = lazy(() => pages.connect().then((m) => ({ default: m.Connect })))
const Insights = lazy(() => pages.insights().then((m) => ({ default: m.Insights })))
const Setup = lazy(() => pages.setup().then((m) => ({ default: m.Setup })))
const Database = lazy(() => pages.database().then((m) => ({ default: m.Database })))
const ManageBooking = lazy(() => pages.manage().then((m) => ({ default: m.ManageBooking })))
const Attending = lazy(() => pages.attending().then((m) => ({ default: m.Attending })))
const AttendingOne = lazy(() => pages.attending().then((m) => ({ default: m.AttendingOne })))
const Privacy = lazy(() => pages.privacy().then((m) => ({ default: m.Privacy })))
const Terms = lazy(() => pages.terms().then((m) => ({ default: m.Terms })))
const Stats = lazy(() => pages.stats().then((m) => ({ default: m.Stats })))
const Developers = lazy(() => pages.developers().then((m) => ({ default: m.Developers })))
const CalendlyAlternative = lazy(() => pages.guideCalendly().then((m) => ({ default: m.CalendlyAlternative })))
const WhatsAppBookingLink = lazy(() => pages.guideWhatsApp().then((m) => ({ default: m.WhatsAppBookingLink })))
const TutorsAndCoaches = lazy(() => pages.guideTutors().then((m) => ({ default: m.TutorsAndCoaches })))
const DoctorsAndClinics = lazy(() => pages.guideDoctors().then((m) => ({ default: m.DoctorsAndClinics })))
const AppointmentMessages = lazy(() => pages.guideMessages().then((m) => ({ default: m.AppointmentMessages })))
const GoogleCalendarBookingPage = lazy(() => pages.guideGoogle().then((m) => ({ default: m.GoogleCalendarBookingPage })))

/** Start each new page at the top, unless the link asks to scroll to a section. Not the first one: guides and legal pages
 *  can be read before the app has loaded, and the reader must keep their place. */
function ScrollToTop() {
  const { pathname, state } = useLocation()
  const shown = useRef({ pathname, state })
  useEffect(() => {
    if (shown.current.pathname === pathname && shown.current.state === state) return
    shown.current = { pathname, state }
    if (!(state as { scrollTo?: string } | null)?.scrollTo) window.scrollTo(0, 0)
  }, [pathname, state])
  return null
}

const KNOWN = ['/', '/login', '/app', '/setup', '/attending', '/stats', '/db', '/privacy', '/terms', '/demo', '/developers', ...GUIDES]
/** Route pattern only: never the handle or anything a person typed. */
// Never record the guest's secret token: /b/<id>/<token> becomes /b/:id.
const routePattern = (p: string) => (KNOWN.includes(p) ? p : p.startsWith('/u/') ? '/u/:handle' : p.startsWith('/embed/') ? '/embed/:handle' : p.startsWith('/b/') ? '/b/:id' : p.startsWith('/attending/') ? '/attending/:id' : p.startsWith('/demo/b/') ? '/demo/b/:id' : p.startsWith('/app/') ? p : '404')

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

/** Tab title, description and canonical address for the page you are on. */
function Seo() {
  const { pathname } = useLocation()
  useEffect(() => applySeo(pathname), [pathname])
  return null
}

/** Safety net: inside another website only /embed/ may show. Loading any other page for real gets it refused. */
function OnlyEmbedIsFramed() {
  const { pathname } = useLocation()
  useEffect(() => { if (framed() && !pathname.startsWith('/embed/')) window.location.reload() }, [pathname])
  return null
}

/** Fetch the next likely pages while the browser is idle, so clicks open instantly. */
function Preload() {
  const { pathname } = useLocation()
  useEffect(() => preloadWhenIdle(nextPages(pathname, hasSessionHint())), [pathname])
  return null
}

export function App() {
  const { pathname } = useLocation()
  return (
    <>
      <ScrollToTop />
      <OnlyEmbedIsFramed />
      <PageViews />
      <Seo />
      <Preload />
      {/* While a page chunk loads: nothing for 200 ms (most loads finish first), then a calm loading screen. */}
      <PageBoundary at={pathname}>
      <Suspense fallback={<PageLoading label="Loading…" />}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/app" element={<HostShell />}>
          <Route index element={<Dashboard />} />
          <Route path="bookings" element={<Bookings />} />
          <Route path="bookings/:id/move" element={<MoveBooking />} />
          <Route path="meetings" element={<Meetings />} />
          <Route path="hours" element={<Hours />} />
          <Route path="insights" element={<Insights />} />
          <Route path="connect" element={<Connect />} />
          <Route path="profile" element={<Profile />} />
        </Route>
        <Route path="/setup" element={<Setup />} />
        <Route path="/attending" element={<Attending />} />
        <Route path="/attending/:id" element={<AttendingOne />} />
        <Route path="/u/:handle" element={<BookingPage />} />
        <Route path="/embed/:handle" element={<Embed />} />
        <Route path="/b/:id/:token" element={<ManageBooking />} />
        <Route path="/b/:id" element={<ManageBooking />} />
        {/* Demo: sample data in the visitor's browser, in every mode. */}
        <Route path="/demo" element={<DemoBooking />} />
        <Route path="/demo/b/:id/:token" element={<DemoManage />} />
        <Route path="/demo/b/:id" element={<DemoManage />} />
        <Route path="/stats" element={<Stats />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/developers" element={<Developers />} />
        <Route path="/guides/calendly-alternative" element={<CalendlyAlternative />} />
        <Route path="/guides/whatsapp-booking-link" element={<WhatsAppBookingLink />} />
        <Route path="/guides/tutors-and-coaches" element={<TutorsAndCoaches />} />
        <Route path="/guides/doctors-and-clinics" element={<DoctorsAndClinics />} />
        <Route path="/guides/appointment-messages" element={<AppointmentMessages />} />
        <Route path="/guides/google-calendar-booking-page" element={<GoogleCalendarBookingPage />} />
        {/* Developer tool: shows raw local data (guest details), so never in production builds. */}
        {import.meta.env.DEV && <Route path="/db" element={<Database />} />}
        <Route path="*" element={<NotFound />} />
      </Routes>
      </Suspense>
      </PageBoundary>
    </>
  )
}
