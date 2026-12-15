import { GuideLayout } from './GuideLayout'

export function WhatsAppBookingLink() {
  return (
    <GuideLayout
      path="/guides/whatsapp-booking-link"
      title="A booking link you can share on WhatsApp"
      answer="Send one link in a WhatsApp chat. The other person opens it, sees only the times you are free, and books. They don’t need another app or an account."
    >
      <h2>Set it up</h2>
      <ol>
        <li>Sign in to Avasara with Google and pick a link name.</li>
        <li>Choose your hours and add a meeting, for example “Intro call, 30 minutes”.</li>
        <li>Connect Google Calendar, so people don’t see times when you are busy.</li>
        <li>On your dashboard, press <b>Share on WhatsApp</b>. A message with your link is ready to send.</li>
      </ol>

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

      <h2>What happens after someone books</h2>
      <ul>
        <li>With Google Calendar connected, the meeting is added to your calendar and Google emails them the invite.</li>
        <li>They get a private link to move or cancel the meeting themselves.</li>
        <li>If they left a phone number, you can open a WhatsApp chat with them in one tap from your bookings.</li>
      </ul>

      <h2>What it doesn’t do yet</h2>
      <p>Avasara does not send WhatsApp messages or reminders for you, and people can’t book inside the chat itself. The link opens in their browser.</p>
      <p className="text-[14px] text-muted-foreground">WhatsApp is a trademark of its owner. Avasara is not connected with it.</p>
    </GuideLayout>
  )
}
