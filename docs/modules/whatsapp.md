# WhatsApp, QR and link previews

Everything here works **without Meta approval**. The WhatsApp Cloud API (automatic messages) is a later, optional Pro feature.

## How it works

| Feature | How | Phase |
|---|---|---|
| Share my link | `https://wa.me/?text=<encoded message + booking link>` opens WhatsApp with the text ready | MVP day 6 |
| Guest one-tap message | Confirmation page has "Message host on WhatsApp" → `https://wa.me/<host number>?text=...` (host opts in with their number) | P1 |
| One-tap reminders | Host dashboard shows a "Send reminder" button per booking that opens WhatsApp with the reminder text; host taps Send | P3 |
| Rich previews | Booking pages serve Open Graph tags (title, host name, image) so the link shows a card in WhatsApp | P3 |
| QR code | Generate a QR of the booking link in the browser (no server) for posters, cards, Instagram | P3 |

Limits to know: WhatsApp's own business QR/short links allow up to 2,000 per number and a pre-filled message up to 140 characters, with no analytics. Our `wa.me` links and our own QR codes do not depend on those.

**Live (15 Dec 2026):** "WhatsApp call" as a meeting place (the host calls; the guest must leave a number), "Remind" per upcoming booking (WhatsApp when the guest left a number, otherwise email) (`lib/host-messages.ts`; the host presses Send), QR code and paste-ready texts on Home (`ShareKit.tsx`).

## What can go wrong

| Risk | Example |
|---|---|
| Previews missing | GitHub Pages serves a single-page app; WhatsApp's crawler sees no per-host tags |
| Bad phone format | Host enters `098...` instead of `9198...`; the link opens nothing |
| Long text cut | Message too long or badly encoded breaks the link |
| Expecting auto messages | Hosts think reminders send by themselves; they don't without the Cloud API |
| Cloud API later | Needs a Meta developer account, business portfolio, WhatsApp Business Account, approved templates, per-message pricing, a 24-hour reply window, and (for many hosts) Tech Provider + Embedded Signup. General AI chatbots are banned on it from January 2026 |

## Guard

- P3 serves Open Graph tags from an Edge Function (or a Cloudflare Worker in P10) at `/u/<handle>`; the SPA stays on Pages.
- Store phone numbers in E.164 (`+91...`) using a validated input.
- `encodeURIComponent` all message text; keep templates short.
- UI says "opens WhatsApp, you tap Send" wherever a WhatsApp button appears.
- Cloud API stays out of v1; documented in the PRD open questions.

## How to test

- Unit: link builder encodes emoji, Hindi text and `&`.
- Manual: tap Share on a phone, confirm text and link; paste the link into a WhatsApp chat and check the preview card (P3); scan the QR with a phone camera.
