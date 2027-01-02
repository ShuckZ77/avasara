import { Link } from 'react-router-dom'
import { GuideLayout } from './GuideLayout'

export function TutorsAndCoaches() {
  return (
    <GuideLayout
      path="/guides/tutors-and-coaches"
      title="A demo class booking link for tutors and coaches"
      answer="Let students, parents and clients book demo classes, doubt sessions and calls in the hours you choose. It is free and works with your Google Calendar."
    >
      <h2>A setup to start from</h2>
      <ul>
        <li><b>Demo class, 30 minutes.</b> A trial class for new students, on Google Meet. Setup has one ready to pick.</li>
        <li><b>One-to-one class, 60 minutes.</b> With a 10-minute break after it.</li>
        <li><b>Doubt session, 15 minutes.</b> Limited to a few each day.</li>
        <li><b>Parent call, 15 minutes.</b> As a phone call: the parent leaves a number and you ring them.</li>
      </ul>

      <h2>Keep control of your day</h2>
      <ul>
        <li><b>Hours</b> can have two parts a day, such as mornings and evenings.</li>
        <li><b>Minimum notice</b> stops someone booking a class that starts in five minutes.</li>
        <li><b>Most per day</b> limits how many of each meeting type you take.</li>
        <li><b>Your own questions</b>, up to five for each meeting type: for example the student’s class and subject, so you are ready before the demo.</li>
        <li><b>Days off</b> close your page for exams, holidays or travel.</li>
        <li><b>Pause</b> hides one meeting type, for example when your demo classes are full.</li>
        <li>Students abroad see every time in their own time zone.</li>
      </ul>

      <h2>Share it with parents</h2>
      <p>Send the link in reply to “Can we try one class first?”, or add it to your Instagram bio. On a poster, use the QR code from your dashboard. We have <Link to="/guides/appointment-messages">messages for parents and students</Link> you can copy, from the first confirmation to a missed class.</p>

      <h2>After the class</h2>
      <p>Mark who came, and see how many don’t. <b>Book next</b> books the following class for the same student with their details filled in, and a thank-you with your link is ready to send.</p>

      <h2>A list you can use</h2>
      <p>Turn on the bookings sheet and each class becomes a row in a Google Sheet in your own Drive: date, time, name, email, phone, notes, answers and status. It updates when someone moves or cancels.</p>

      <h2>For coaching institutes and admissions teams</h2>
      <p>Today each teacher or counsellor needs their own link. That can work for a small team that lists its links on one page. Avasara does not yet have:</p>
      <ul>
        <li>one team link that gives each booking to the next free counsellor</li>
        <li>a manager’s view of everyone’s bookings</li>
        <li>a connection to an admissions CRM or calling system</li>
      </ul>
      <p>If your institute needs these, <a href="https://github.com/ShuckZ77/avasara/issues">tell us on GitHub</a>. Real examples help us decide what to build first.</p>

      <h2>Good to know</h2>
      <ul>
        <li>One person books each time. Group classes are not supported yet.</li>
        <li>Payments are not built in. You can put your payment link in the meeting description.</li>
      </ul>
    </GuideLayout>
  )
}
