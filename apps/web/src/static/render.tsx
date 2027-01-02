import type { ComponentType } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom'
import { Developers } from '@/pages/Developers'
import { AppointmentMessages } from '@/pages/guides/AppointmentMessages'
import { CalendlyAlternative } from '@/pages/guides/CalendlyAlternative'
import { DoctorsAndClinics } from '@/pages/guides/DoctorsAndClinics'
import { GoogleCalendarBookingPage } from '@/pages/guides/GoogleCalendarBookingPage'
import { TutorsAndCoaches } from '@/pages/guides/TutorsAndCoaches'
import { WhatsAppBookingLink } from '@/pages/guides/WhatsAppBookingLink'
import { Privacy } from '@/pages/legal/Privacy'
import { Terms } from '@/pages/legal/Terms'
import { Status } from '@/pages/Status'

// Build-time only (apps/web/static-text.ts): public pages as plain HTML. Never imported by the app itself.
const COMPONENTS: Record<string, ComponentType> = {
  '/guides/calendly-alternative': CalendlyAlternative,
  '/guides/whatsapp-booking-link': WhatsAppBookingLink,
  '/guides/tutors-and-coaches': TutorsAndCoaches,
  '/guides/doctors-and-clinics': DoctorsAndClinics,
  '/guides/appointment-messages': AppointmentMessages,
  '/guides/google-calendar-booking-page': GoogleCalendarBookingPage,
  '/developers': Developers,
  '/status': Status,
  '/privacy': Privacy,
  '/terms': Terms,
}

export function pageHtml(path: string): string {
  const Page = COMPONENTS[path]
  if (!Page) throw new Error(`static: no component for ${path}`)
  return renderToStaticMarkup(<StaticRouter location={path}><Page /></StaticRouter>)
}
