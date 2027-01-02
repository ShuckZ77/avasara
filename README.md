<p align="center">
  <img src="apps/web/public/og.png" alt="Avasara: your booking link that lives in your own Google. Share on WhatsApp, pick a time, in your calendar." width="720">
</p>

<h1 align="center">Avasara</h1>

<p align="center">
  <b>A free, open-source Calendly alternative for Google Calendar and WhatsApp.</b><br>
  Share one link, people pick a time you're free, and it lands in your Google Calendar with a Meet link.<br>
  "Does Tuesday work?" can retire.
</p>

<p align="center">
  <a href="https://bookavasara.pages.dev/">Live site</a> ·
  <a href="https://bookavasara.pages.dev/demo">Try the demo</a> ·
  <a href="https://bookavasara.pages.dev/developers">Developer guide</a> ·
  <a href="docs/README.md">Docs</a>
</p>

<p align="center">
  <a href="https://github.com/ShuckZ77/Avasara/actions/workflows/deploy.yml"><img src="https://github.com/ShuckZ77/Avasara/actions/workflows/deploy.yml/badge.svg" alt="Tests and deploy"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
</p>

<p align="center">
  <img src="apps/web/public/pictures/booking-meetings.webp" alt="A booking page on a phone: a list of meetings to choose from" width="250">
  <img src="apps/web/public/pictures/booking-times.webp" alt="The same page after choosing a meeting: a calendar and the free times" width="250">
</p>

*Avasara* is Sanskrit for "the right moment". It is made in India, for anyone who shares their time one-to-one: tutors, coaches, doctors, consultants, founders, salespeople.

## Why Avasara

| Your data stays in your Google | Made for WhatsApp | Free and open |
| --- | --- | --- |
| Bookings go into your own Google Calendar and a Google Sheet in your own Drive. Leave any time with all of it. | Share your link where people already talk, and send ready-written reminders in one tap. | MIT licence and no paid plan. It runs on free tiers, and you can host your own copy. |

> **Status (January 2027): live.** Hosts sign in with Google and set up a link, and guests book, move and cancel for real. Google Calendar, Meet invites and the bookings sheet all work. Avasara asks Google only for non-sensitive permissions (busy times, a calendar of its own, files it creates), so connecting shows no warning screen. Details: [docs/progress.md](docs/progress.md).

## Highlights

### For you, the host
- **Ready in a few minutes:** sign in with Google, pick a ready-made meeting, connect your calendar. You get your link, a QR code and texts to paste.
- **Your hours, your rules:** weekly hours, days off, notice time, how far ahead people can book, and until when they can change a booking.
- **Your own questions:** up to five for each meeting type, from ready-made sets or your own words. You read the answers on the booking, in the invite and in your sheet.
- **Meet anywhere:** Google Meet, phone, WhatsApp call, your own Zoom or Teams link, or in person.
- **Bookings in one place:** today and tomorrow at a glance with one-tap WhatsApp reminders, private notes only you can see, a mark for who came, and "Book next" for the same person. The **I'm attending** tab lists meetings you booked with others.
- **Fewer no-shows:** your reminder carries a "Still coming?" link. The guest taps Yes, or frees the time for someone else.
- **Offer times:** pick up to three free times and get a ready WhatsApp text with your link.
- **Insights:** which meetings and which places (WhatsApp, website, QR) bring bookings. No cookies.

### For your guests
- **No account needed,** unless you ask guests to sign in with Google (off by default, per meeting type; it stops made-up email addresses). They pick a meeting, a day and a time, shown in their own time zone, and book.
- **A private link** to move or cancel, plus an "add to calendar" link for Google and an .ics file for other calendars.
- **Phone-first pages** that load fast on slow networks.

### Google, done properly
- **Your busy times stay hidden:** guests only see that you're free, never what you're busy with.
- **Real calendar events, in a calendar of their own:** each booking goes into an "Avasara" calendar in your Google account with a Meet link, and also shows on your main calendar. The invite carries your own message and a reschedule/cancel link.
- **Reminders you choose:** an email and a pop-up before each meeting, from Google.
- **Narrow permissions:** Avasara sees only when you're busy and can change only its own calendar and files. No Gmail, no contacts.
- **A bookings sheet in your Drive:** every booking is written there, with retries if Google is slow.

### For websites and developers
- **Embed:** paste two lines to put your booking page on any website, inline or as a pop-up button.
- **REST API with keys:** read free times and bookings, and book, move or cancel from your own server. See the API below.
- **Open source:** read the code, run your own copy, change anything.

### Safe by design
- The server checks every booking with the same scheduling code as the app, and **the database itself refuses overlapping bookings**.
- **Row-level security** with exact permissions for each role, tested on real Postgres and probed from outside.
- **Abuse limits and a bot check** on booking. No secret ever reaches the browser.
- **Privacy-first analytics:** no cookies and no personal data, and Do Not Track is honoured.
- **A health check every 6 hours** emails the owner if anything fails.

## Compared with Calendly, Cal.com and Google

| Free plans | Avasara | Calendly Free | Cal.com Individuals | Google booking page, personal account |
| --- | --- | --- | --- | --- |
| Meeting types | Up to 50 | 1 | Unlimited | 1 booking page |
| Calendars checked | Your main Google calendar | 1 | Unlimited | Several need a paid plan |
| Automatic reminder emails | Not yet | Paid plans | Yes | Listed under paid plans |
| Team scheduling | No | Paid plans | Paid plans | Co-hosts on some paid plans |
| Open source | Yes (MIT) | No | Hosted version: no. Cal.diy, which you host: yes (MIT) | No |

Checked on 2 January 2027 on each company's own pages. Sources, and when to choose one of the others: **[the full comparison](https://bookavasara.pages.dev/guides/calendly-alternative)**.

## The API at a glance

Make a key in the dashboard (**Website and API**). Read-only keys can see; full-access keys can also book. Keys belong on your server: browsers can't call the API, on purpose.

```bash
curl "https://osltydpcgirnqtygvcxa.supabase.co/functions/v1/api/v1/free-times?meeting=intro-call" \
  -H "Authorization: Bearer $AVASARA_KEY"
```

| Call | What it does | Key |
| --- | --- | --- |
| `GET /me` | Whose key this is | Read |
| `GET /meetings` | Your meeting types and their names | Read |
| `GET /free-times` | Free start times for a meeting (up to 31 days) | Read |
| `GET /bookings` | Your bookings by date and status, 100 at a time | Read |
| `GET /bookings/{id}` | One booking | Read |
| `POST /bookings` | Book a free time; the answer includes the guest's change link | Full |
| `POST /bookings/{id}/move` | Move it to another free time | Full |
| `POST /bookings/{id}/cancel` | Cancel it | Full |

Bookings made through the API follow the same rules as the booking page: same free times, Google Calendar event, invite and limits. Errors come back as JSON with an `AVA-` code and a plain message.

Full guide with Node.js and Python examples: **[/developers](https://bookavasara.pages.dev/developers)** · Machine-readable: **[openapi.json](https://bookavasara.pages.dev/openapi.json)** · Error codes: [docs/errors.md](docs/errors.md)

## Coming next
- **AI assistants that book you:** Claude, ChatGPT and others will find a time and book through an MCP server, with the guest confirming.
- **Webhooks:** your program gets told about new, moved and cancelled bookings, so it doesn't need to keep asking.
- **Automatic reminders**, team accounts, Hindi, and a self-host Docker image.

The full plan is in [docs/progress.md](docs/progress.md).

## Run it locally
Needs Node 22+ and pnpm (`npm i -g pnpm`). With no settings, the app runs in demo mode and keeps its data in your browser.

```bash
pnpm install
pnpm dev     # http://localhost:5173/avasara/
pnpm test    # unit and database tests (Vitest)
pnpm e2e     # end-to-end tests (Playwright, uses your installed Chrome)
pnpm tour    # every key screen on iPhone (Safari's engine) and Android
pnpm build   # production build in apps/web/dist
pnpm lint    # oxlint
```

To run your own live copy, you need your own Supabase project and Google client: start with [docs/setup/day-0-accounts.md](docs/setup/day-0-accounts.md).

Every push to `main` runs the unit and end-to-end tests (both link styles), a size budget and a dependency audit. A separate job, the only one with the release keys, then deploys the server functions to Supabase and the site to Cloudflare Pages, and runs a health check.

## How it's built
- **Web app:** React, Vite, TypeScript (strict), Tailwind, shadcn/ui. Hosted on Cloudflare Pages.
- **Server:** Supabase: Google sign-in, Postgres with row-level security, and Edge Functions (Deno).
- **Shared booking engine:** plain TypeScript with no dependencies, used by the app, the server and the tests alike.

```
apps/web/src/
  pages/            Landing, BookingPage (/u/:name), Demo, ManageBooking (/b/...), Embed, Developers, Attending,
                    Login, Dashboard + host/ (Setup, Bookings, Meetings, Hours, Insights, Profile, Connect), guides/, legal/
  components/       booking/, host/, landing/, layout/, brand/, ui/ (shadcn/ui, themed)
  data/             DataStore contract; LocalStore (demo, IndexedDB) and SupabaseStore (cloud)
  lib/              routing (link styles), SEO, analytics, theme, ics, format, links
  styles/tokens.css design tokens (light + dark)
apps/web/public/    embed.js, openapi.json, icons
apps/web/functions/ Cloudflare Pages Function: the host's name in link previews
supabase/
  migrations/       numbered SQL files + schema tests (real Postgres via PGlite)
  functions/        slots, book, manage, track, api, google-calendar, host-actions, health
                    _shared/: core scheduling, booking API, public API, HTTP, database
e2e/                Playwright tests (# links + clean links)
docs/               product, design and module docs; start at docs/README.md
```

## Contributing
Issues and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md).

## License
[MIT](LICENSE)
