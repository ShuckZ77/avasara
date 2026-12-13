import { useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { Toaster } from '@/components/ui/sonner'
import { track } from '@/lib/analytics'
import { Landing } from '@/pages/Landing'
import { Login } from '@/pages/Login'
import { Dashboard } from '@/pages/Dashboard'
import { BookingPage } from '@/pages/BookingPage'
import { NotFound } from '@/pages/NotFound'
import { Stats } from '@/pages/Stats'

/** Start each new page at the top, unless the link asks to scroll to a section. */
function ScrollToTop() {
  const { pathname, state } = useLocation()
  useEffect(() => {
    if (!(state as { scrollTo?: string } | null)?.scrollTo) window.scrollTo(0, 0)
  }, [pathname, state])
  return null
}

const KNOWN = ['/', '/login', '/app', '/stats']
/** Route pattern only: never the handle or anything a person typed. */
const routePattern = (p: string) => (KNOWN.includes(p) ? p : p.startsWith('/u/') ? '/u/:handle' : '404')

function PageViews() {
  const { pathname } = useLocation()
  useEffect(() => {
    track('page_viewed', { path: routePattern(pathname) })
  }, [pathname])
  return null
}

export function App() {
  return (
    <>
      <ScrollToTop />
      <PageViews />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/app" element={<Dashboard />} />
        <Route path="/u/:handle" element={<BookingPage />} />
        <Route path="/stats" element={<Stats />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <Toaster position="bottom-center" />
    </>
  )
}
