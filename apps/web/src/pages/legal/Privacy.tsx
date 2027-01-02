import { Link } from 'react-router-dom'
import { LegalLayout } from './LegalLayout'

const REPO = 'https://github.com/ShuckZ77/Avasara'

/** Plain-language privacy policy, written from what the app actually does. Review with a lawyer before launch. */
export function Privacy() {
  return (
    <LegalLayout title="Privacy Policy" updated="2 January 2027">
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
        <li><b>Host account</b>: name, email address and profile photo from your sign-in, your link name, headline, place, time zone, working hours, meeting types, and any meeting link, address or invite message you add. Used to run your booking page.</li>
        <li><b>Calendar access (only if you connect Google Calendar)</b>: we check when you are busy so guests only see free times, and we add the meetings guests book (with a video link). We don’t read the titles or details of your other events.</li>
        <li><b>Guest details</b>: name, email, and optionally phone number, notes and your answers to the host’s own questions. Used to create the booking, send the invite and let the host contact you about the meeting. If a host asks for it, we use your name and email from Google for that booking, and note that Google confirmed the email.</li>
        <li><b>Meetings you attend</b>: if you sign in, you can see, move and cancel bookings made with the email address Google confirmed for your account.</li>
        <li><b>Hosts’ private notes</b>: a host can write a note on a booking, for example what to prepare. Only that host sees it, here and in their own Google Sheet if they turned it on. A host can also mark whether someone came; only that host sees the mark.</li>
        <li><b>Booking alerts (only if a host turns them on)</b>: the address and keys of that browser, which its maker gives us to deliver alerts. An alert shows the guest’s name, the meeting and the time on the host’s device, never an email, phone number or note. Deleted when the host turns alerts off or signs out on that device.</li>
        <li><b>Booking records</b>: who booked which time, so we can prevent double bookings and show the host their schedule. If a host’s reminder asks “Still coming?”, your answer is kept with the booking and the host sees it.</li>
        <li><b>Abuse protection</b>: to stop spam bookings we count how often the same internet address, email or booking is used. The counters hold a scrambled code, not the address or email itself, and stop counting within a day. When you fill in the booking form, Cloudflare Turnstile may check that you are a person (see “Cookies and storage”).</li>
        <li><b>Product analytics</b>: anonymous events such as “a time was picked” or “a booking was completed”, with a random visit id that is not linked to you. They never include names, emails, phone numbers, notes, answers or exact times. We also count when a page fails, with the page’s type but not your details, and which link or well-known site brought a new host, such as a guide, a booking page or Google. They are sent to our own server, never to an analytics company, and hosts see only totals for their own page. If your browser sends Do Not Track or Global Privacy Control, we record nothing.</li>
      </ul>

      <h2>Google user data</h2>
      <p>This applies to hosts who sign in with Google or connect a Google feature. Each feature is optional and asks for your permission on its own.</p>
      <ul>
        <li><b>What we access</b>: your name, email address and profile photo when you sign in. If you connect Google Calendar: when you are busy (never the titles or details of your events), and permission to make one calendar of its own, called “Avasara”, and manage events only in that calendar. If you choose more calendars that should block your time: the names of your calendars, read each time you open that list and not kept. If you turn on the bookings sheet: only the files Avasara creates in your Drive. Avasara has no access to your Gmail or contacts.</li>
        <li><b>How we use it</b>: to hide the times you are busy from guests; to add, move or cancel the meetings guests book in your Avasara calendar, with a Google Meet link and an invite (you are added to each one, so it also shows on your main calendar, with the reminders you chose); to ask you about a booking when you delete its event in Google Calendar; and to keep your bookings sheet up to date. Avasara changes only the calendar and events it created.</li>
        <li><b>What we store</b>: your Google email address, an encrypted access key (token), the ID of your Avasara calendar, the IDs of other calendars you choose to check (not their names; an ID can be an email address), the ID and Meet link of events we create, your reminder choices, and the ID of your bookings sheet. We check your busy times when they are needed and don’t save them.</li>
        <li><b>How we protect it</b>: the token is encrypted before it is saved, the encryption key is kept apart from the database, and only our server can use it. It is never sent to a browser. Connections use HTTPS.</li>
        <li><b>Who receives it</b>: guests see your free times and receive the invite for the meeting they book. Three service providers process it only to run Avasara: Supabase (our database and server, in Tokyo, Japan), Cloudflare (website hosting) and GitHub (an encrypted copy of our database, made each night and deleted after 30 days). We don’t share Google data with anyone else: no advertisers, data brokers or AI providers, and we never sell it.</li>
        <li><b>How long we keep it, and deleting it</b>: your busy times are used for that one request and never stored. Event IDs and Meet links stay with the booking they belong to. The encrypted key and your choice of calendars are kept until you disconnect or delete your account. “Disconnect Google” on My Home and “Delete my account” in Profile delete it and ask Google to cancel our access; if Google doesn’t confirm, we tell you how to remove it yourself. The encrypted nightly copies still hold it for up to 30 days. You can also remove Avasara at any time in your <a href="https://myaccount.google.com/connections" target="_blank" rel="noopener noreferrer">Google Account</a>. Events and sheets already made stay in your own Google account.</li>
        <li><b>AI</b>: we don’t use Google user data, including data from Google Workspace APIs, to develop, improve or train AI or machine learning models.</li>
      </ul>
      <p>
        Avasara’s use and transfer of information received from Google APIs adheres to the{' '}
        <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">Google API Services User Data Policy</a>,
        including the Limited Use requirements. We use Google data only to provide the booking features you see, we don’t use it
        for advertising, we don’t sell it, and no person reads it except when you ask us for help, for security, or when the law requires it.
      </p>

      <h2>Where your information lives</h2>
      <ul>
        <li><b>Our database</b> (hosted with Supabase, in Tokyo, Japan) holds accounts and booking records. Data is encrypted in transit.</li>
        <li><b>A nightly copy</b> of that database is encrypted, saved at GitHub and deleted after 30 days. With it we can bring bookings back if something breaks.</li>
        <li><b>Your Google Calendar</b> receives the meetings, if you connect it. A copy of your bookings can also go to a Google Sheet in your own Drive, if you turn that on.</li>
        <li><b>The demo page</b>: bookings you try on the demo (a sample host) stay in your own browser on this device and are never sent to us.</li>
      </ul>

      <h2>Who we share it with</h2>
      <ul>
        <li><b>The host you book</b> sees the details you enter for that booking. A host can also connect their own programs (for example a customer list) with a key they create; those programs then see that host’s bookings.</li>
        <li><b>Websites that show a booking page</b>: if you book on a host’s own website, our page runs inside it. We tell that website only which meeting and time were booked, never who booked.</li>
        <li><b>Service providers</b> that run Avasara for us, only to provide the service: Supabase (database and server), Cloudflare (website hosting and bot protection), GitHub (the encrypted nightly copy) and Google (sign-in, and Calendar and Sheets when you connect them). Google Calendar sends the invites; we use no other email service.</li>
        <li><b>The maker of the host’s browser</b> (Google, Apple, Mozilla or Microsoft) delivers booking alerts, if the host turned them on. They are encrypted for the host’s device, so the maker can’t read them.</li>
        <li>We don’t sell or rent personal data, and we don’t share it for advertising.</li>
      </ul>

      <h2>Cookies and storage</h2>
      <p>
        We don’t use advertising or tracking cookies, and the site loads no third-party fonts. We use
        two third-party scripts. Google’s sign-in button loads on the sign-in page, where hosts connect Google, and on a booking form whose host asks guests to sign in with Google (Google’s
        privacy policy applies to it). Cloudflare Turnstile, our bot check, loads only when you reach the details step of a
        booking; it receives technical details such as your internet address and browser type to tell people from bots, under
        its <a href="https://www.cloudflare.com/turnstile-privacy-policy/" target="_blank" rel="noopener noreferrer">privacy terms</a>. We store a few small
        settings in your browser: your theme (light or dark), your chosen time zone, and, if you sign in, your session, the time of the newest booking you have seen here, when you opened a reminder for a coming meeting, and whether alerts are on. We also
        keep the last 500 actions we counted on this device (the same anonymous events as above), and, for this tab only, a
        random visit id and the label of the link or site you came from, such as “whatsapp”.
      </p>

      <h2>How long we keep it</h2>
      <p>
        Bookings are kept while the host’s account is active so they can see their history. Hosts can delete their account
        themselves with “Delete my account” in Profile, once all their meetings are over or cancelled, so no guest is left with a dead
        link. It deletes their sign-in, profile, hours, meeting types, bookings, notes, API keys, alert devices and Google connection at once.
        Events and sheets already in their own Google account stay there. If they can’t use that button, they can ask us (see contact
        below) and we do it within 30 days. Deleted information leaves the encrypted nightly copies within 30 more days. If a host changes their link name or their account is
        deleted, we keep the old link name for 12 months, so nobody else can take it and receive their guests. Anonymous visit counts
        stay, without a link to the deleted host. Our server logs hold
        no names, emails or notes and are kept for about a day; our providers’ technical logs can hold the email address of a
        signed-in person for about a day. Anonymous analytics are deleted after about 13 months.
      </p>

      <h2>Your rights</h2>
      <p>
        You can ask to see, correct, export or delete your information, and you can withdraw consent (for example by
        disconnecting Google Calendar). Hosts can save their profile, hours, meeting types, bookings and notes as one file with
        “Download my data” in Profile. Guests can cancel or reschedule from the private link in their confirmation, and can ask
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
        requests, including deleting your data: email <a href="mailto:iitbhu.rishish7@gmail.com" className="break-all">iitbhu.rishish7@gmail.com</a>, or reach the maintainer
        through <a href={REPO}>GitHub</a>. See also our <Link to="/terms">Terms</Link>.
      </p>
    </LegalLayout>
  )
}
