import { Route, Routes } from 'react-router-dom'
import { Toaster } from '@/components/ui/sonner'
import { Landing } from '@/pages/Landing'
import { Login } from '@/pages/Login'
import { Dashboard } from '@/pages/Dashboard'
import { BookingPage } from '@/pages/BookingPage'
import { NotFound } from '@/pages/NotFound'

export function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/app" element={<Dashboard />} />
        <Route path="/u/:handle" element={<BookingPage />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <Toaster position="bottom-center" />
    </>
  )
}
