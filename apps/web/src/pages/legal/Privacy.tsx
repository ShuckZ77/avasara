import { Link } from 'react-router-dom'
import { LegalLayout } from './LegalLayout'

const REPO = 'https://github.com/ShuckZ77/avasara'

/** Plain-language privacy policy, written from what the app actually does. Review with a lawyer before launch. */
export function Privacy() {
  return (
    <LegalLayout title="Privacy Policy" updated="14 December 2026">
      <p>
        Avasara is a booking link: hosts share it, and guests use it to book a time. This page explains what information we
        handle, why, and your choices. In short: <b>we collect only what a booking needs, we never sell it, and we don’t track
        you across the web.</b>
      </p>

      <h2>Who this covers</h2>
      <ul>
        <li><b>Hosts</b>: people who create a booking link.</li>
        <li><b>Guests</b>: people who book a time with a host. Guests don’t need an account.</li>
      </ul>

      <h2>What we collect and why</h2>
      <ul>
        <li><b>Host account</b>: name, email address and profile photo from your sign-in, your link name, headline, place, time zone, working hours and meeting types. Used to run your booking page.</li>
        <li><b>Calendar access (only if you connect Google Calendar)</b>: we check when you are busy so guests only see free times, and we add the meetings guests book (with a video link). We don’t read the titles or details of your other events.</li>
        <li><b>Guest details</b>: name, email, and optionally phone number and notes you choose to share. Used to create the booking, send the invite and let the host contact you about the meeting.</li>
        <li><b>Booking records</b>: who booked which time, so we can prevent double bookings and show the host their schedule.</li>
        <li><b>Product analytics</b>: anonymous events such as “a time was picked” or “a booking was completed”, with a random visit id that is not linked to you. They never include names, emails, phone numbers, notes or exact times. If your browser sends Do Not Track or Global Privacy Control, we record nothing.</li>
      </ul>

      <h2>Google user data</h2>
      <p>
        Avasara’s use and transfer of information received from Google APIs adheres to the{' '}
        <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">Google API Services User Data Policy</a>,
        including the Limited Use requirements. We use Google data only to provide the booking features you see, we don’t use it
        for advertising, we don’t sell it, and no person reads it except when you ask us for help, for security, or when the law requires it.
      </p>

      <h2>Where your information lives</h2>
      <ul>
        <li><b>Our database</b> (hosted with Supabase, in Tokyo, Japan) holds accounts and booking records. Data is encrypted in transit.</li>
        <li><b>Your Google Calendar</b> receives the meetings, if you connect it. A copy of your bookings can also go to a Google Sheet in your own Drive, if you turn that on.</li>
        <li><b>The demo page</b>: bookings you try on the demo (sample host “Priya”) stay in your own browser on this device and are never sent to us.</li>
      </ul>

      <h2>Who we share it with</h2>
      <ul>
        <li><b>The host you book</b> sees the details you enter for that booking.</li>
        <li><b>Service providers</b> that run Avasara for us (database hosting, email delivery, and Google when you connect it), only to provide the service.</li>
        <li>We don’t sell or rent personal data, and we don’t share it for advertising.</li>
      </ul>

      <h2>Cookies and storage</h2>
      <p>
        We don’t use advertising or tracking cookies, and the site loads no third-party fonts. The only third-party script
        is Google’s sign-in button, loaded on the sign-in page only (Google’s privacy policy applies to it); booking pages
        load none. We store a few small
        settings in your browser: your theme (light or dark), your chosen time zone, and, for hosts, your signed-in session.
      </p>

      <h2>How long we keep it</h2>
      <p>
        Bookings are kept while the host’s account is active so they can see their history. When a host deletes their account,
        their profile, meeting types and bookings are deleted. Anonymous analytics are kept in aggregate.
      </p>

      <h2>Your rights</h2>
      <p>
        You can ask to see, correct, export or delete your information, and you can withdraw consent (for example by
        disconnecting Google Calendar). Guests can cancel or reschedule from the private link in their confirmation, and can ask
        the host or us to delete their booking details. These rights apply under India’s Digital Personal Data Protection Act,
        2023 and, where relevant, the GDPR.
      </p>

      <h2>Security</h2>
      <p>
        Data is protected by row-level security (each host can only reach their own records), guests’ private booking links are
        stored only as secure hashes, and connections use HTTPS. See our <a href={`${REPO}/blob/main/SECURITY.md`}>security policy</a> to report a problem.
      </p>

      <h2>Children</h2>
      <p>Avasara isn’t meant for children under 18 to create accounts.</p>

      <h2>Changes and contact</h2>
      <p>
        If we change this policy we’ll update the date above and, for important changes, tell hosts in the app. Questions or
        requests: reach the maintainer through <a href={REPO}>GitHub</a>. See also our <Link to="/terms">Terms</Link>.
      </p>
    </LegalLayout>
  )
}
