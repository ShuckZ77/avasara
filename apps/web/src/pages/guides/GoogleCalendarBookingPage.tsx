import { Link } from 'react-router-dom'
import { Comparison } from './Comparison'
import { GuideLayout } from './GuideLayout'

// Checked against Google's help pages on 2 Jan 2027 (links under the table). Re-check before editing.
const ROWS: [string, ...string[]][] = [
  ['Kinds of meetings', 'Up to 50, each with its own length and place', 'One booking page'],
  ['Where you set it up', 'In the browser, on a phone or a computer', 'On a computer, not in the Calendar phone app'],
  ['Hides times when you’re busy', 'Yes, from your main Google calendar', 'Yes. Checking several calendars needs a paid plan'],
  ['Guest reminders', 'Not automatic. One tap opens a ready WhatsApp message or email, and you send it', 'Automatic emails are listed under paid plans'],
  ['What guests fill in', 'Name, email, phone and a note', 'Name and email, plus fields you add'],
  ['Payments', 'Not built in', 'Through Stripe, with some paid Workspace plans'],
  ['List of bookings', 'In your calendar and in a Google Sheet in your Drive', 'In your calendar'],
  ['On your own website', 'Yes', 'Yes'],
  ['Price', 'Free', 'Free'],
]

export function GoogleCalendarBookingPage() {
  return (
    <GuideLayout
      path="/guides/google-calendar-booking-page"
      title="Google Calendar’s free booking page: what you get"
      answer="A personal Google account gets one booking page, which Google calls an appointment schedule. If you offer one kind of meeting and have a computer to set it up on, it may be all you need."
    >
      <h2>Set it up in Google Calendar</h2>
      <p>Use a computer. Google says you can’t create an appointment schedule in the Calendar app for Android, iPhone or iPad.</p>
      <ol>
        <li>Open Google Calendar. At the top left, click <b>Create</b>, then <b>Appointment schedule</b>.</li>
        <li>Give it a title, then set how long each appointment is and the days and hours people can book. Click <b>Next</b>.</li>
        <li>Choose where you meet: Google Meet, in person or by phone. Add a short description.</li>
        <li>Check the booking form, then click <b>Save</b>.</li>
        <li>On the left, under “Booking pages”, point at your page and click <b>Copy link</b>. Paste the link into a chat or an email.</li>
      </ol>
      <p>Don’t worry if today looks full. Google asks for at least 4 hours’ notice unless you change that under “Scheduling window”.</p>

      <h2>What is free and what needs a paid plan</h2>
      <p>With a free personal account you can create a single booking page. Google lists these as extras for eligible Google One or Google Workspace plans:</p>
      <ul>
        <li>more than one appointment schedule</li>
        <li>automatic email reminders</li>
        <li>checking several calendars for busy times</li>
      </ul>
      <p>Payments, and a code that checks a guest’s email address, need an eligible Workspace plan. Google’s list doesn’t show them for Google One.</p>

      <h2>Stay with Google if</h2>
      <ul>
        <li>You offer one kind of meeting.</li>
        <li>You want your own questions on the booking form.</li>
        <li>You already pay for a plan that includes the extras you need.</li>
        <li>You’d rather not connect another service to your calendar.</li>
      </ul>

      <h2>A separate booking link helps if</h2>
      <ul>
        <li>You offer several kinds of meetings, such as a 15-minute call and a one-hour class.</li>
        <li>You do everything on your phone, including the setup.</li>
        <li>You want each booking as a row in a Google Sheet.</li>
        <li>You talk to people on <Link to="/guides/whatsapp-booking-link">WhatsApp</Link> and want the link and the <Link to="/guides/appointment-messages">reminder text</Link> ready to send.</li>
      </ul>
      <p>Avasara does these for free. It still uses your Google Calendar: it hides your busy times and adds each booking there.</p>

      <h2>Side by side</h2>
      <Comparison label="Avasara and Google’s free booking page" tools={['Avasara', 'Google booking page, free personal account']} rows={ROWS} />
      <p className="text-[14px] text-muted-foreground">
        Checked on 2 January 2027, on Google’s help pages. We have not tested every detail in a free account. Plans change, so confirm with Google:{' '}
        <a href="https://support.google.com/calendar/answer/10729749">create an appointment schedule</a>,{' '}
        <a href="https://support.google.com/calendar/answer/10733297">share it</a>,{' '}
        <a href="https://support.google.com/calendar/answer/16287038">what paid plans add</a>,{' '}
        <a href="https://support.google.com/calendar/answer/13762729">payments</a>,{' '}
        <a href="https://support.google.com/calendar/answer/11902347">email checks</a>.
      </p>
      <p>Looking at Calendly or Cal.com too? See <Link to="/guides/calendly-alternative">all four free plans compared</Link>.</p>
      <p className="text-[14px] text-muted-foreground">Google Calendar is a trademark of Google LLC. Avasara is not connected with Google.</p>
    </GuideLayout>
  )
}
