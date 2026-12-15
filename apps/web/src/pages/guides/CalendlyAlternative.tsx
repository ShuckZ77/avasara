import { GuideLayout } from './GuideLayout'

const TOOLS = ['Avasara', 'Calendly Free', 'Cal.com Individuals', 'Google Calendar booking page (personal account)']
// Checked against each company's own pages on 15 Dec 2026 (links under the comparison). Re-check before editing.
const ROWS: [string, ...string[]][] = [
  ['Meeting types', 'No limit today', '1', 'Unlimited', '1 booking page'],
  ['Google Meet link', 'Yes', 'Yes', 'Yes', 'Yes'],
  ['Calendars checked', 'Your main Google calendar', '1', 'Unlimited', 'Checking several needs a paid plan'],
  ['Automatic reminder emails', 'Not yet', 'Paid plans', 'Yes', 'Listed under paid plans'],
  ['Live copy in your own Google Sheet', 'Yes, built in', 'We found none built in', 'Not listed on its pricing page', 'Not listed'],
  ['Open source', 'Yes (MIT)', 'No', 'Hosted version: no, since April 2026. Cal.diy, which you host yourself: yes (MIT)', 'No'],
]

export function CalendlyAlternative() {
  return (
    <GuideLayout
      path="/guides/calendly-alternative"
      title="A free, open-source Calendly alternative"
      answer="Avasara is a free booking link for people who use Google Calendar. You can add as many meeting types as you need, and your bookings go into your own Google account. If you need team scheduling or lots of integrations, Calendly or Cal.com will suit you better today."
    >
      <h2>Free plans compared</h2>
      <div className="grid gap-3">
        {ROWS.map(([feature, ...values]) => (
          <section key={feature} className="rounded-2xl border border-line bg-surface p-4">
            <h3 className="font-sans text-[16.5px] font-semibold">{feature}</h3>
            <dl className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {values.map((v, i) => (
                <div key={TOOLS[i]}>
                  <dt className={i ? 'text-[13.5px] text-muted-foreground' : 'text-[13.5px] font-semibold text-accent-ink'}>{TOOLS[i]}</dt>
                  <dd className="text-[15px]">{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <p className="text-[14px] text-muted-foreground">
        Checked on 15 December 2026. Plans change, so confirm on each company’s page:{' '}
        <a href="https://calendly.com/pricing">Calendly</a>, <a href="https://cal.com/pricing">Cal.com</a>,{' '}
        <a href="https://cal.com/blog/cal-com-goes-closed-source-why">Cal.com’s move to closed source</a>,{' '}
        <a href="https://support.google.com/calendar/answer/16287038">Google Calendar</a>.
      </p>

      <h2>Choose Avasara if</h2>
      <ul>
        <li>You work alone and need more than one kind of meeting, such as a short intro call and a longer session.</li>
        <li>You want each booking in your own Google Calendar and Google Sheet, so you keep them if you leave.</li>
        <li>You want to read the code, change it or run your own copy. It is MIT licensed.</li>
      </ul>

      <h2>Choose another tool if</h2>
      <ul>
        <li><b>You schedule for a team.</b> Avasara has no team pages, and can’t share bookings out between people yet. Look at the paid plans of Calendly or Cal.com.</li>
        <li><b>You need automatic reminder emails.</b> Cal.com includes them free.</li>
        <li><b>You use Outlook or Apple Calendar.</b> Avasara works with Google Calendar only.</li>
        <li><b>You need just one simple page.</b> Google Calendar’s own booking page may be enough.</li>
      </ul>

      <h2>How to switch</h2>
      <ol>
        <li>Sign in with Google and choose your link name.</li>
        <li>Set the days and hours people can book, then add your meeting types.</li>
        <li>Connect Google Calendar, so busy times are hidden and meetings are added for you.</li>
        <li>Replace the old link in your bio, email signature and website. Keep the old account until its last meeting is over.</li>
      </ol>
      <p className="text-[14px] text-muted-foreground">Calendly, Cal.com and Google Calendar are trademarks of their owners. Avasara is not connected with them.</p>
    </GuideLayout>
  )
}
