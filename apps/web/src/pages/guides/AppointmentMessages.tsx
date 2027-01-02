import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { GOOGLE_MEET } from '@core/model.ts'
import { CopyBox } from '@/components/host/CopyBox'
import { cancelledText, movedText, reminderText } from '@/lib/host-messages'
import { GuideLayout } from './GuideLayout'

// Three messages are the app's own words, with blanks instead of a real booking, so the guide can't drift from the app.
const ANY_DAY = new Date('2027-01-04T04:30:00Z')
const BLANK = { guestName: '[name]', eventTitle: '[appointment]', meeting: GOOGLE_MEET, meetUrl: '[meeting link]', start: ANY_DAY }
const blanks = (text: string) => text.replace(/\b(on|to) \S+ \d+ \S+ at [^()\n]+ \(/, '$1 [day and date] at [time] (').replace('[me]', '[your name]')
const REMINDER = blanks(reminderText(BLANK as Parameters<typeof reminderText>[0], '[me]', 'Asia/Kolkata'))
const MOVED = blanks(movedText(BLANK, ANY_DAY, '[me]', 'Asia/Kolkata'))
const CANCELLED = blanks(cancelledText(BLANK, '[me]', 'Asia/Kolkata', '[your booking link]'))

function Message({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <section className="min-w-0">
      <h3 className="mb-2 font-sans text-[16px] font-semibold">{title}</h3>
      {children && <p className="mb-2 text-[15px] text-muted-foreground">{children}</p>}
      <CopyBox prose text={text} label={`message: ${title}`} />
    </section>
  )
}

export function AppointmentMessages() {
  return (
    <GuideLayout
      path="/guides/appointment-messages"
      title="Appointment messages you can copy"
      answer="A good appointment message says who, what, when and where, and gives one way to change it. Copy one below, replace the words in [brackets], and send it on WhatsApp or SMS."
    >
      <h2>Confirm an appointment</h2>
      <Message title="Confirm with a client" text={'Hi [name], your [appointment] is confirmed for [day and date] at [time].\n\nWhere: [address or meeting link]\n\nIf you need to change it, just reply here.\n[your name]'} />
      <Message title="Confirm with a patient" text={'Hello [name], your appointment with Dr [name] is on [day and date] at [time].\n\nWhere: [clinic name and address]\n\nPlease come 5 minutes early. To change the time, call [number].'} />
      <Message title="Confirm with a parent" text={"Hello [parent's name], [child's name]'s demo class is on [day and date] at [time].\n\nJoin here: [meeting link]\n\nPlease keep a notebook and the school textbook ready. If the time doesn't suit you, reply here and we'll find another.\n[your name]"} />

      <h2>Send a reminder</h2>
      <Message title="The day before" text={REMINDER} />
      <Message title="The same morning" text={'Good morning [name], see you today at [time] for our [appointment].\n\nWhere: [address or meeting link]\n\nRunning late? Send me a message here.'} />
      <Message title="Short enough for SMS" text={'Reminder: [appointment] with [your name], [day and date], [time]. To change it, call [number].'} />

      <h2>Move an appointment</h2>
      <Message title="Ask for another time" text={'Hi [name], something has come up and I need to move our [appointment] on [day and date]. Would [first time] or [second time] suit you? If neither works, tell me what does.\n\nSorry for the trouble.\n[your name]'}>Use this when you haven’t agreed a new time yet.</Message>
      <Message title="You have already moved it" text={MOVED} />

      <h2>Cancel an appointment</h2>
      <Message title="You have to cancel" text={CANCELLED}>Say sorry once, give a reason if you can, and offer a way to book again.</Message>

      <h2>When someone did not come</h2>
      <Message title="A missed appointment" text={"Hi [name], we missed you at [time] today. I hope everything is all right. If you'd still like to meet, pick a new time here: [your booking link]\n[your name]"}>People forget, and some are ill. Ask first and blame nobody.</Message>

      <h2>Ask someone to pick a time</h2>
      <Message title="Reply to “When are you free?”" text={"Hi [name], here are the times I'm free: [your booking link]. Pick any one that suits you."} />
      <Message title="When you can't talk now" text={"Thanks for your message. I'm with someone until [time]. To fix a time to talk, choose one here: [your booking link]"} />

      <h2>Good habits</h2>
      <ul>
        <li><b>Keep health details out.</b> Others may see the screen. Write “your appointment”, not the reason for it.</li>
        <li><b>Write the date as well as the day.</b> “Monday” can mean two different days.</li>
        <li><b>Add the time zone</b> when the other person lives abroad. Our examples say India Standard Time. Change it if yours is different, and delete it if everyone is in the same place.</li>
        <li><b>Message only people who gave you their number for this.</b></li>
      </ul>

      <h2>Less typing with Avasara</h2>
      <p>People pick a time from your <Link to="/guides/whatsapp-booking-link">booking link</Link>, and each upcoming booking has a <b>Remind</b> button. It opens WhatsApp with the day-before reminder above already filled in, if the person left a phone number, or your email app if they didn’t. When you move or cancel a booking, the matching message is ready too.</p>
      <p>You press Send each time. Avasara does not send WhatsApp messages or SMS by itself.</p>
      <p className="text-[14px] text-muted-foreground">WhatsApp is a trademark of its owner. Avasara is not connected with it.</p>
    </GuideLayout>
  )
}
