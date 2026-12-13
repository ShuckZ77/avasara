import { Link } from 'react-router-dom'
import { LegalLayout } from './LegalLayout'

/** Plain-language terms of use. Review with a lawyer before launch. */
export function Terms() {
  return (
    <LegalLayout title="Terms of Use" updated="14 December 2026">
      <p>These terms apply when you use Avasara, as a host or as a guest. By using it you agree to them.</p>

      <h2>The service</h2>
      <p>
        Avasara lets hosts share a booking link and lets guests book a time. The software is open source under the MIT License;
        these terms cover the hosted service. Some features are in development and may change.
      </p>

      <h2>Your account (hosts)</h2>
      <ul>
        <li>Give accurate information and keep your sign-in secure.</li>
        <li>You’re responsible for your booking page, your meetings and how you treat your guests’ information.</li>
        <li>Don’t pretend to be someone else or a business you don’t represent.</li>
      </ul>

      <h2>Acceptable use</h2>
      <ul>
        <li>No spam, harassment, fraud, or unlawful content.</li>
        <li>Don’t book times you don’t intend to keep, or use automated tools to flood a page with bookings.</li>
        <li>Don’t try to break, overload or get around the security of the service.</li>
      </ul>
      <p>We may suspend accounts or links that break these rules or put others at risk.</p>

      <h2>Bookings</h2>
      <p>
        A booking is an arrangement between the host and the guest. Avasara helps you schedule it but isn’t a party to it and
        isn’t responsible for whether a meeting happens, what is discussed, or any payment between you.
      </p>

      <h2>Availability and changes</h2>
      <p>
        We work to keep Avasara running and accurate, but it is provided “as is”, without warranties. We may change or stop
        features, and will give reasonable notice of major changes where we can.
      </p>

      <h2>Liability</h2>
      <p>
        To the extent the law allows, Avasara and its maintainers aren’t liable for indirect losses, or for losses caused by
        missed or double-booked meetings, outages or third-party services such as Google.
      </p>

      <h2>Privacy</h2>
      <p>How we handle personal data is explained in our <Link to="/privacy">Privacy Policy</Link>.</p>

      <h2>Changes to these terms</h2>
      <p>We may update these terms; the date above shows the latest version. Continuing to use Avasara means you accept the update.</p>
    </LegalLayout>
  )
}
