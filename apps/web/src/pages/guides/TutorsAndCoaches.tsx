import { GuideLayout } from './GuideLayout'

export function TutorsAndCoaches() {
  return (
    <GuideLayout
      path="/guides/tutors-and-coaches"
      title="A booking link for tutors and coaches"
      answer="Let students, parents and clients book trial classes, doubt sessions and calls in the hours you choose. It is free and works with your Google Calendar."
    >
      <h2>A setup to start from</h2>
      <ul>
        <li><b>Trial class, 30 minutes.</b> For new students, on Google Meet.</li>
        <li><b>One-to-one class, 60 minutes.</b> With a 10-minute break after it.</li>
        <li><b>Doubt session, 15 minutes.</b> Limited to a few each day.</li>
        <li><b>Parent call, 15 minutes.</b> As a phone call: the parent leaves a number and you ring them.</li>
      </ul>

      <h2>Keep control of your day</h2>
      <ul>
        <li><b>Minimum notice</b> stops someone booking a class that starts in five minutes.</li>
        <li><b>Most per day</b> limits how many of each meeting type you take.</li>
        <li><b>Days off</b> close your page for exams, holidays or travel.</li>
        <li><b>Pause</b> hides one meeting type, for example when your trial classes are full.</li>
        <li>Students abroad see every time in their own time zone.</li>
      </ul>

      <h2>A list you can use</h2>
      <p>Turn on the bookings sheet and each class becomes a row in a Google Sheet in your own Drive: date, time, name, email, phone, notes and status. It updates when someone moves or cancels.</p>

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
