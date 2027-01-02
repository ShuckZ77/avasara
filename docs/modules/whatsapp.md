# WhatsApp, QR and link previews

Everything here works **without Meta approval**. The WhatsApp Cloud API (automatic messages) is a later, optional Pro feature.

## How it works

| Feature | How | Phase |
|---|---|---|
| Share my link | `https://wa.me/?text=<encoded message + booking link>` opens WhatsApp with the text ready | MVP day 6 |
| Guest one-tap message | Confirmation page has "Message host on WhatsApp" → `https://wa.me/<host number>?text=...` (host opts in with their number) | P1 |
| One-tap reminders | Host dashboard shows a "Send reminder" button per booking that opens WhatsApp with the reminder text; host taps Send | P3 |
| Rich previews | A small Cloudflare Pages Function (`apps/web/functions/u/[[path]].ts`) writes the host's name into the title and preview tags that WhatsApp and others read, so a shared link shows "Book a time with Anita" | Built 2 Jan 2027 |
| QR code | Generate a QR of the booking link in the browser (no server) for posters, cards, Instagram | P3 |

Limits to know: WhatsApp's own business QR/short links allow up to 2,000 per number and a pre-filled message up to 140 characters, with no analytics. Our `wa.me` links and our own QR codes do not depend on those.

**Live (15 Dec 2026):** "WhatsApp call" as a meeting place (the host calls; the guest must leave a number), "Remind" per upcoming booking (WhatsApp when the guest left a number, otherwise email) (`lib/host-messages.ts`; the host presses Send), QR code and paste-ready texts on Home (`ShareKit.tsx`). Since 2 Jan 2027 also a text for a Google Maps listing (`?src=maps`) and "Copy link" for each meeting under Meetings (`?meeting=<slug>`).

**Live (2 Jan 2027), all sent by the host:**
- **Today and tomorrow** on My Home (`TodayTomorrow.tsx`, `lib/agenda.ts`): everyone of both days in the host's time zone, three a day at first, each with Remind until the meeting starts. After a tap it says "Opened 10:12", kept on this device by booking and start time (`lib/reminded.ts`), forgotten after the meeting. Never "Sent": we can't know. No "remind everyone": bulk messages put the host's number at risk. The list is asked again when the host comes back to a page left open (`useMyBookings`), so nobody who cancelled gets a reminder.
- **"Still coming?"** in the reminder (after 0016): one line with a link to `/c/<id>` (`pages/Coming.tsx`, server `_shared/coming-api.ts`), where the guest says "Yes, I'm coming" or "I can't come". The links are asked for when the list loads, for the next 48 hours, 20 at a time (`useComingLinks`): waiting after the tap would hold up WhatsApp, and some browsers then block it. No link (not run yet, offline): exactly the old reminder, no error. A yes shows as "Said yes" beside the name until the meeting starts. No answer shows nothing. The page never claims the host "knows": only "Anita can see". How the link is protected: [auth-and-tokens.md](auth-and-tokens.md).
- **Offer times** beside the link on My Home (`OfferTimes.tsx`, loaded when opened): up to three free times from the `slots` function, in a text with the link. Nothing is held, and the text says so. If the clocks change between two of them, each names its own zone.
- **After a meeting:** "Say thank you" with the link; after a "Didn't come" mark, "Invite Rahul to pick another time"; after "Book next", "Tell Rahul" with the guest's private link (`lib/host-messages.ts`).
- **Numbers:** `waNumber()` makes every link. wa.me needs the country code, so a number without one is read as Indian when the host is in India (`098765 43210` becomes `919876543210`); a number that can't work there goes to email instead.

## What can go wrong

| Risk | Example |
|---|---|
| Previews without a name | The function couldn't ask our server within its time limit, or the daily limit of Cloudflare's free plan is used up: the normal page is sent, with the general preview |
| Bad phone format | Host enters `098...` instead of `9198...`; the link opens nothing |
| Long text cut | Message too long or badly encoded breaks the link |
| Expecting auto messages | Hosts think reminders send by themselves; they don't without the Cloud API |
| Cloud API later | Needs a Meta developer account, business portfolio, WhatsApp Business Account, approved templates, per-message pricing, a 24-hour reply window, and (for many hosts) Tech Provider + Embedded Signup. General AI chatbots are banned on it from January 2026 |

## Guard

- Link previews: `public/_routes.json` sends only `/u/*` through the function; every other address stays a plain file. Free plan: 100,000 function requests a day. **Owner setting, once:** Cloudflare, `bookavasara`, Settings, Runtime, "Fail open", so booking pages keep opening after that ([docs](https://developers.cloudflare.com/pages/functions/pricing/)). Only known preview readers wait for the name; people get the page at once. The function asks `slots` for `action: card` (name and headline only, own limit in `core/limits.ts`), escapes both (`lib/link-preview.ts`) and never blocks the page. It sends the same safety headers as the static files (`lib/site-headers.ts`) plus `X-Avasara-Page: function`, which tells you it ran. The GitHub Pages copy has no functions, so its previews stay general.
- Store phone numbers in E.164 (`+91...`) using a validated input.
- `encodeURIComponent` all message text; keep templates short.
- UI says "opens WhatsApp, you tap Send" wherever a WhatsApp button appears.
- Cloud API stays out of v1; documented in the PRD open questions.

## How to test

- Unit: link builder encodes emoji, Hindi text and `&`; `lib/after.test.ts` (days, texts), `components/host/after.test.tsx` (screens).
- Manual: tap Share on a phone, confirm text and link; paste the link into a WhatsApp chat and check the preview card (WhatsApp keeps an old card for a while: add `?x=1` to see a new one); scan the QR with a phone camera.
