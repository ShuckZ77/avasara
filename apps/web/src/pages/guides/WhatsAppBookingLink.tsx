import { Link } from 'react-router-dom'
import { GuideLayout } from './GuideLayout'

const SHOTS = [
  ['booking-meetings.webp', 'An Avasara booking page on a phone, with a list of meetings to choose from'],
  ['booking-times.webp', 'The same booking page after choosing a meeting: a calendar and the free times'],
]

export function WhatsAppBookingLink() {
  return (
    <GuideLayout
      path="/guides/whatsapp-booking-link"
      title="WhatsApp appointment booking with one free link"
      answer="Send one link in a WhatsApp chat. The other person opens it, sees only the times you are free, and books. They don’t need another app or an account."
    >
      <h2>Set it up</h2>
      <ol>
        <li>Sign in to Avasara with Google and pick a link name.</li>
        <li>Choose your hours and add a meeting, for example “Intro call, 30 minutes”.</li>
        <li>Connect Google Calendar, so people don’t see times when you are busy.</li>
        <li>On your dashboard, press <b>Share on WhatsApp</b>. A message with your link is ready to send.</li>
      </ol>

      <figure className="my-2">
        <div className="grid max-w-[560px] grid-cols-2 gap-3 sm:gap-5">
          {SHOTS.map(([file, alt]) => <img key={file} src={`${import.meta.env.BASE_URL}pictures/${file}`} alt={alt} width={390} height={640} loading="lazy" className="h-auto w-full rounded-2xl border border-line" />)}
        </div>
        <figcaption className="mt-2 text-[14px] text-muted-foreground">What people see after they tap your link: your meetings, then the times you are free.</figcaption>
      </figure>

      <h2>Link or WhatsApp bot?</h2>
      <p>With a link, the booking opens in the browser, not inside the chat. That suits one person with a few meetings a day: there is nothing to program, and you don’t need the WhatsApp API.</p>
      <p>A bot answers inside the chat. It suits a business with staff and many chats a day. Someone has to set it up and look after it, and some messages sent through WhatsApp’s business platform cost money (<a href="https://whatsappbusiness.com/products/platform-pricing/">its prices</a>, checked on 2 January 2027). Avasara is not a bot.</p>

      <h2>Good places for the link</h2>
      <ul>
        <li>The website field of your WhatsApp Business profile.</li>
        <li>An away message or quick reply in WhatsApp Business.</li>
        <li>Your answer to “When are you free?”</li>
        <li>Your Instagram bio or email signature.</li>
      </ul>

      <h2>Messages you can copy</h2>
      <blockquote>Hi! Pick any time that suits you here: [your link]. It shows only the times I’m free.</blockquote>
      <blockquote>Thanks for your message. I’m with clients until evening. Please book a short call here: [your link]</blockquote>
      <p>Need a confirmation, a reminder or a polite way to cancel? See our <Link to="/guides/appointment-messages">appointment messages</Link>.</p>

      <p>Want to suggest a few times yourself? <b>Offer times</b> on your dashboard writes a message with up to three of your free times and the link. The times stay open to everyone until someone books, and the message says so.</p>

      <h2>What happens after someone books</h2>
      <ul>
        <li>With Google Calendar connected, the meeting is added to your calendar and Google emails them the invite.</li>
        <li>They get a private link to move or cancel the meeting themselves, until the time you set.</li>
        <li>If they left a phone number, you can open a WhatsApp chat with them in one tap from your bookings. <b>Remind</b> opens it with the reminder already written. Your dashboard lists everyone who comes today and tomorrow.</li>
      </ul>

      <h2>What it doesn’t do yet</h2>
      <p>Avasara does not send WhatsApp messages or reminders for you, and people can’t book inside the chat itself. The link opens in their browser.</p>
      <p className="text-[14px] text-muted-foreground">WhatsApp is a trademark of its owner. Avasara is not connected with it.</p>
    </GuideLayout>
  )
}
