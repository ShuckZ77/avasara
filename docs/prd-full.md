# Avasara PRD

> Full PRD exported from the Claude Doc on 4 Dec 2026. Diagrams are in the PDF copy and the Claude Doc. For the showcase build, `AGENTS.md`, `architecture.md` and the module docs win where they differ (for example, the showcase keeps shared code in `supabase/functions/_shared/core/` until P8 moves to a monorepo).

Dec 3, 2026

## Summary

Avasara (Sanskrit for "the right moment") is an open-source, MIT-licensed booking app that replaces Calendly. Hosts sign in with Google, guests book from a link, and every booking lands in the host's own calendar, Google Sheet and Drive folder. It ships as a hosted cloud you run and as a self-hosted app anyone can run.

Research on competitors, AI, WhatsApp, Google sign-in and UI/UX: [Deep dive](prd-deep-dive.md)

| Area | Decision |
| --- | --- |
| Goal | Open-source project plus a hosted cloud; GitHub stars for your portfolio |
| Audience | Individuals, professionals, orgs and creators; WhatsApp-first |
| License | MIT core in a public repo; cloud-only billing and abuse controls in a private repo |
| Sign-in | Any Google account |
| Database | SQL: SQLite for standalone, Postgres (Supabase or any) for cloud and orgs, via Drizzle ORM |
| Google Sheet | Live mirror of every booking, plus email copies in one Drive folder |
| Hosting in v1 | Showcase first on GitHub Pages + Supabase; Docker, Apps Script and your Cloudflare cloud follow in later phases, none dropped |
| Email | Calendar invites plus confirmations from the host's Gmail (send-only); SMTP fallback; inbox never read |
| Front end | React + Vite + Tailwind + shadcn/ui |
| Brand | Dawn: cream, saffron, rose, ink; Fraunces + Instrument Sans; Devanagari mark |
| Languages | English and Hindi at launch, translation-ready |
| AI in v1 | Paste-to-propose, ask-to-book, agent booking via MCP; bring your own key |
| Admin | Full host dashboard + slim instance admin; team admin in v2 |
| Payments | v2; all v1 bookings are free |
| Cloud pricing | Free for individuals, Pro about $5/month, Teams about $8/user |

**The pitch in six slides**

| Slide | Message |
| --- | --- |
| 1. Problem | People who sell 1:1 time pay $10 to $16 a month for Calendly and still chase no-shows on WhatsApp. |
| 2. Product | Avasara: a free, open-source booking link that lives in your own Google Calendar, Sheet and Drive. |
| 3. Who | Coaches, counsellors, advisors, tutors, consultants and creators. |
| 4. Why it wins | WhatsApp-first sharing, your data in your Google, and AI assistants can book you. |
| 5. How it runs | Free on GitHub Pages + Supabase today; Docker and a hosted cloud next. |
| 6. Plan | Showcase in 1.5 weeks, one new feature every week after. |

## Why I said 5 months, and the new math

A working showcase on your GitHub takes about 1.5 weeks; the 5-month figure was for everything at once. It counted all four hosting modes, the admin console, API, MCP, Hindi and Google verification as one release, at 20 hours a week. That is the wrong shape for a solo product builder.

**Where the time really goes with an AI coding agent.** The agent writes code in minutes. Your hours go into four things it cannot do for you:

1. **Setup by hand:** Google Cloud, Supabase and GitHub settings (about 3 hours, once).
2. **Testing on real things:** booking from your phone, checking the event lands in Google Calendar, trying two time zones.
3. **Fixing what the agent got wrong:** usually sign-in tokens, time zones and deploy settings.
4. **Waiting on your plan's limits:** Claude Pro has a five-hour limit and a weekly limit, so a long day of coding gets paused.

**New math (my estimates, not measured):**

| Release | Your hours | Calendar time at about 4 hours a day |
| --- | --- | --- |
| Showcase MVP on GitHub Pages | 35 to 45 | 1.5 weeks |
| Each later phase (one feature group) | 12 to 20 | about 1 week |
| Every feature we discussed, in 10 phases | about 200 in total | about 3 months, live and usable from week 2 |

The app is usable from the first 1.5 weeks; every later week adds one visible feature you can post about. That is also better for GitHub stars than one big launch.

## Who it's for

The first users are people who sell their time one-to-one: coaches, counsellors, advisors, consultants, tutors, and creators who sell calls. They need a link that looks trustworthy, collects the right details, and cuts no-shows, without learning software.

| Person | What they need | Avasara feature | Phase |
| --- | --- | --- | --- |
| Career or life coach | Intro call + paid sessions, intake questions | Event types, custom form; payments | MVP; v2 |
| Counsellor | Privacy, calm look, reschedule without awkward chats | No notes stored by default, self-serve reschedule link | MVP; P1 |
| Financial or legal advisor | Professional look, buffers between meetings, daily cap | Buffers, daily limit, own-domain later | P1; cloud Pro |
| Tutor | Weekly repeat slots, parents booking on WhatsApp | WhatsApp share, recurring (v1.5) | P3; v1.5 |
| Consultant or freelancer | Lead form on their own website | Embed, intake API | P5 |
| Instagram or YouTube creator | One link in bio, many session types | Link-in-bio page, QR | P3 |
| Small org or clinic front desk | Many hosts, round-robin | Teams | v2 |

**What makes a normal user recommend it:** sign in with Google, set hours, share a link in under 3 minutes; every booking appears in their own Google Calendar and Sheet; it's free, and nothing is locked in.

## Build phases

Showcase first, then one small phase a week. Each phase ends with something you can demo and post, and no discussed feature is dropped; v1.5 and v2 items follow after phase 10.

| Phase | When | What ships | Your hours |
| --- | --- | --- | --- |
| MVP: Showcase | Days 1–8 | Google sign-in, Calendar booking, Supabase, public booking page on GitHub Pages | 35–45 |
| P1 Booking polish | Week 3 | Reschedule and cancel links, confirmation and reminder emails from Gmail, buffers, daily limit | 15 |
| P2 Your data in Google | Week 4 | Live Sheet mirror and Drive folder of email copies | 12 |
| P3 Share anywhere | Week 5 | Full form builder, link-in-bio page, WhatsApp share, QR code | 16 |
| P4 AI helpers | Week 6 | Paste-to-propose, ask-to-book (free Groq or Gemini key) | 14 |
| P5 Open API | Week 7 | REST API, API keys, webhooks, intake for org websites, embed | 18 |
| P6 AI agents | Week 8 | MCP server so Claude or ChatGPT can book you | 12 |
| P7 Launch polish | Week 9 | Hindi, accessibility, README, demo video, submit Google verification | 16 |
| P8 Self-host | Week 10 | Docker image with SQLite; step-by-step guide | 18 |
| P9 Sheets-only mode | Week 11 | Apps Script backend for people without Supabase | 18 |
| P10 Hosted cloud | Week 12 | avasara.app on Cloudflare, instance admin, groundwork for Pro | 20 |
| v1.5 | After | WhatsApp Business reminders, Instagram comment-to-DM, meeting brief, smart intake, insights, no-show guard, file upload, conditional fields, recurring, Zapier |  |
| v2 | Later | Payments (Razorpay + Stripe), teams, round-robin, group sessions, team admin, Outlook, WhatsApp bot |  |

## Week 1 showcase

By day 8, anyone with a Google account can sign in on your GitHub Pages site, set their hours, and share a link where guests book a real Google Calendar meeting with a Meet link. Each day ends with a check you do yourself; do not start the next day until it passes.

| Day | Build | You check |
| --- | --- | --- |
| 0 (by hand, 3 h) | Accounts: GitHub repo, Supabase project, Google Cloud project with Calendar API and OAuth client | Supabase shows Google as an enabled sign-in provider |
| 1 | React + Vite + Tailwind app, Dawn colours and fonts, auto-deploy to GitHub Pages | Site opens at yourname.github.io/avasara on your phone |
| 2 | Database tables with row-level security; Google sign-in asking for calendar access; refresh token saved server-side | You sign in; your row exists; the token is not readable from the browser |
| 3 | Host setup: choose link name, weekly hours, first event type (title, length, Google Meet) | Edit hours, reload, they stay |
| 4 | Slot engine with tests (time zones, buffers, past times); `slots` edge function subtracts your Google busy times | Tests pass; add a busy event in Calendar and that time disappears |
| 5 | Guest page: day strip, times, details form; `book` edge function re-checks the slot, saves it, creates the Calendar event with Meet link and invites the guest | Book from your phone with a second email; the invite arrives; two fast clicks on one slot give one booking |
| 6 | Host bookings list, confirmation screen, "Share on WhatsApp" button | The WhatsApp message opens with your link |
| 7 | Empty states, error messages, mobile pass, README with screenshots and a GIF | A friend books you without help |
| 8 | Spare day for fixes, then post it | Repo public, link in your profile |

**Honest limits of the showcase.** Until Google verifies the app, sign-in shows an "unverified app" warning and only test users you add (up to 100) can sign in. Supabase's free project pauses after a week with no activity, so keep it in use or upgrade later. Emails come from Google Calendar's own invite only; branded emails arrive in P1.

## Showcase architecture

_(Diagram: Showcase architecture · 3 free services. See the PDF or the Claude Doc.)_

The browser never holds a Google secret: sign-in goes through Supabase Auth, and only the two edge functions use the saved refresh token to read busy times and create the event. Google requires `access_type=offline` and `prompt=consent` at sign-in to return that refresh token, and Supabase leaves storing and refreshing it to the app. Free limits: 500 MB database, 500,000 edge function calls and 50,000 monthly users. The code for these functions lives in the shared core package, so the Docker version reuses it in P8.

## How it looks and feels

The product has five layers. The top two are what people see and touch; the core logic is written once; only the bottom two change when you move from the showcase to Docker or the cloud.

_(Diagram: UI/UX layers · front end and back end. See the PDF or the Claude Doc.)_

A guest finishes in three screens and under a minute, on a phone, without creating an account. These wireframes show layout and order; the real screens use the Dawn colours and fonts ([Dawn mockup](https://claude.ai/artifact/KjSpVE5tqonKY4XgZDtyJi)).

_(Diagram: Guest booking flow · 3 phone screens. See the PDF or the Claude Doc.)_

The host's home answers three questions: who am I meeting today, how do I share my link, and how is my week going.

_(Diagram: Host home · desktop wireframe. See the PDF or the Claude Doc.)_

The full screen list and the design rules, including the 10 tells of an AI-generated look and what replaces each, are in Visual design and Screens below.

## Building with a coding agent on a $20 plan

Claude Pro ($20 a month) includes Claude Code, with a five-hour limit and a weekly limit. ChatGPT Plus includes OpenAI's coding agent too. Small, well-described tasks use far fewer tokens than open-ended chats, and they produce fewer wrong guesses.

**Token-saving rules**

1. **One task per session.** Start a fresh session for each row of the day's plan; long sessions re-read old history and burn tokens.
2. **Keep a short `AGENTS.md`** (one page) in the repo: stack, folder map, commands, rules. ChatGPT's agent reads it directly; for Claude Code add a one-line `CLAUDE.md` containing `@AGENTS.md`. You never re-explain the project.
3. **Plan first, then build.** Ask for a 5-line plan, approve it, then let it write code. Rejecting a plan is cheap; rejecting 400 lines is not.
4. **Name the files.** "Edit `src/pages/Book.tsx`" costs less than "find where booking happens".
5. **Paste errors, not files.** Give the exact error text and the command you ran.
6. **Switch tools when you hit a limit.** Same repo, same `AGENTS.md`; continue in the other agent.
7. **No new libraries without asking.** Every dependency is more code for the agent to read later.

**Prompt template** (copy for every task):

```
Read AGENTS.md first.
Task: Day 4 — slot engine in packages/core/src/slots.ts.
Input: weekly hours, event length, buffers, busy ranges, guest time zone.
Output: list of free start times in UTC.
Rules: TypeScript strict; no new dependencies; don't touch other files.
Tests: write Vitest tests for DST change, buffer overlap, past times, full day busy.
Done when: `pnpm test` passes. Show me the test output.
First reply with a 5-line plan and wait for my OK.
If you are unsure how an external API works, link the official doc page instead of guessing.
```

**Verification so nothing is made up**

- Every external call (Google, Supabase) must cite the official doc page in a code comment.
- The agent must run the tests and paste the output; "should work" is not done.
- You run the day's manual check from the Week 1 table before merging.
- One pull request per task, so a bad change is easy to undo.
- Once a week, ask the other agent (ChatGPT if you built with Claude, or the reverse) to review the week's diff for security and bugs.

**Starter `AGENTS.md` outline:** product in two lines; stack (React, Vite, Tailwind, Supabase, Deno edge functions); folders; commands (`pnpm dev`, `pnpm test`, `supabase functions deploy`); rules (no secrets in the browser, all times stored in UTC, RLS on every table, Dawn tokens only, plain copy); definition of done.

## Self-hosting and Docker (phase 8)

Docker comes after the showcase, and you won't write it from scratch: the agent writes two files, and you run four commands. Docker packs the app, its server and its database into one box that runs the same on any computer or server.

**What the agent builds in P8:** a `Dockerfile` that builds the React app and the Node API into one image, and a `docker-compose.yml` that runs it with a folder for the SQLite database file. The booking logic is the same core package the Supabase edge functions use, so nothing is rewritten.

**What a self-hoster does (and what you test on your laptop first):**

1. Install Docker Desktop (Windows or Mac) or Docker Engine (Linux server).
2. Create a Google OAuth client in their own Google Cloud project; redirect URL `http://localhost:8080/auth/callback` for testing.
3. Download the repo's `docker-compose.yml` and `.env.example`; rename it to `.env` and fill in `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `APP_URL`, and a random `ENCRYPTION_KEY`.
4. Run `docker compose up -d`.
5. Open `http://localhost:8080`, sign in with Google, and book a test meeting.
6. **On a real server:** point a domain at it, add the bundled Caddy service for automatic HTTPS, and change `APP_URL` and the Google redirect URL to the domain.
7. **Update:** `docker compose pull && docker compose up -d`.
8. **Backup:** copy the `data` folder (it holds the SQLite file) somewhere safe, daily.
9. **Switch to Postgres:** set `DATABASE_URL` to their Supabase or Postgres URL and run the one-time move command `docker compose run app migrate-to-postgres`.

**Your P8 checks:** it starts on your laptop from a clean folder; a booking survives `docker compose down` then `up`; the README steps work for a friend who has never used Docker.

## How booking works

Both ways are in v1: hosts build their own booking form, and orgs can push leads from their own websites through the API. They share one booking engine, so a booking made either way looks the same in the dashboard, Sheet and calendar.

**1. Hosted booking page with a form builder (v1).** The host creates an event type, then adds fields in a simple builder: drag to reorder, mark required, add help text. The page works on any hosting mode, including GitHub Pages.

| Field type | v1 | Notes |
| --- | --- | --- |
| Name, email | Yes | Always on; email is verified by the confirmation link |
| Phone with country code | Yes | Defaults to +91; WhatsApp opt-in tick box |
| Short text, long text | Yes | Character limits |
| Dropdown, single choice, multiple choice | Yes |  |
| Number, date, URL | Yes |  |
| Consent checkbox | Yes | For privacy or terms links |
| Hidden field | Yes | Filled from the link, such as ?source=instagram |
| File upload | v1.5 | Saved to the host's Drive folder |
| Show a field only if another answer matches | v1.5 | Conditional logic |

**2. Headless intake for orgs with their own sites (v1).** An org keeps its own landing page and form, and Avasara handles the scheduling. Three ways, from easiest to most flexible:

- **Embed:** one script tag shows the Avasara picker inside their page. Their fields can pre-fill ours.
- **Pre-filled link:** their form redirects to `avasara.app/acme/demo?name=…&email=…&phone=…`, so the guest only picks a time.
- **Intake API:** their server sends `POST /v1/leads` with name, email, phone and any custom fields, using an API key. Avasara stores the lead, returns a personal booking link, and can send it to the lead by email or a WhatsApp link. When the lead books, a signed webhook tells their system.

**Guardrails.** API keys are scoped per host or org and can be revoked. The intake API is rate-limited, accepts browser calls only from the org's listed website domains, and never sends messages to a lead without the org's opt-in flag.

## Architecture

_(Diagram: Avasara architecture · 4 entry points, 1 API, 1 core. See the PDF or the Claude Doc.)_

Guests and hosts use the React app; org websites and AI agents call the same API directly. The core package holds all booking logic once, so each hosting mode only swaps the thin API runtime and the database driver.

Repo layout (one monorepo, pnpm workspaces): `packages/core`, `packages/db` (Drizzle schema, SQLite and Postgres drivers), `packages/google`, `packages/ai`, `packages/ui` (Dawn components), `apps/web`, `apps/api`, `apps/mcp`, `apps/embed`, `deploy/docker`, `deploy/supabase`, `deploy/apps-script`, `deploy/cloudflare`.

## Data and storage

One SQL schema runs on SQLite (standalone, one file) and Postgres (Supabase, Neon or an org's own server), written once with Drizzle ORM. Moving from SQLite to Supabase is an export and import followed by a config switch, not live sync.

| Table | Holds |
| --- | --- |
| users | Host profile, language, time zone, accent colour |
| connections | Encrypted Google refresh token, granted scopes, status |
| event\_types | Title, length, location, buffers, notice, limits, form fields (JSON) |
| availability | Weekly hours, date overrides, holidays |
| bookings | Slot start and end, guest, answers, status, source (page, API, agent) |
| leads | Intake API submissions not yet booked |
| api\_keys, webhooks | Hashed keys, scopes, signed endpoint secrets |
| audit\_log | Who did what, including AI agents |

**No double-booking.** A Postgres exclusion constraint that rejects overlapping time ranges for the same host, plus a fresh Google free/busy re-check before saving, means two guests clicking the same slot at once get one booking and one "just taken" message.

**Sheet mirror.** After each booking change, a background job writes one row to the host's "Avasara bookings" Sheet and saves the confirmation email as a file in the same Drive folder. If Google is slow or down, the job retries; the database stays the source of truth. Google allows about 300 Sheet writes a minute per app, so jobs are queued.

## Google, email and permissions

Avasara asks only for the narrowest Google permissions, which keeps it out of Google's "restricted" class and its paid yearly security audit.

| Permission | Why | Google class |
| --- | --- | --- |
| Sign in (openid, email, profile) | Identify the host | Basic |
| calendar.freebusy + calendar.events.owned | Read busy times, create the meeting with a Meet link | Sensitive |
| gmail.send | Send confirmations and reminders from the host's address | Sensitive |
| drive.file | Create and write only the files Avasara made (the Sheet and email copies) | Non-sensitive |

**Emails.** Google Calendar sends the invite itself. Avasara sends a branded confirmation, a reminder and a reschedule or cancel email from the host's Gmail. Hosts without Google, or self-hosters who prefer it, use SMTP or Resend. Avasara never reads the inbox; guest replies arrive in the host's normal inbox.

**Verification for the hosted cloud.** Sensitive permissions need Google's app verification: a privacy policy, a verified domain, and a short demo video. Until approved, the cloud is limited to 100 test users.

## AI features

AI is a helper that saves typing, never the product itself. Every AI feature is off by default, runs on the host's own key (Claude, OpenAI, Gemini, OpenRouter or local Ollama), and the app works fully without it.

| Feature | Version | What the user sees | How it works |
| --- | --- | --- | --- |
| Paste-to-propose | v1 | Host pastes "Tue or Wed after 3, 45 min" and gets a one-guest link with those slots | Model returns structured JSON (days, ranges, length); the engine checks it against the real calendar before showing anything |
| Ask-to-book | v1 | Guest types "next week evening, I'm in Dubai" and the picker jumps to matching times in their zone | Model turns text into a filter; times always come from the engine, never invented |
| Agent booking | v1 | Claude or ChatGPT can find times and book the host | MCP server over the public API; an agent booking stays pending until the guest clicks the email confirmation |
| Meeting brief | v1.5 | A short note 10 minutes before each call | Summarises form answers and past bookings with this guest |
| Smart intake | v1.5 | AI drafts booking questions from a one-line goal and tags answers | Suggestions the host accepts or edits |
| Weekly insights | v1.5 | "Tuesdays fill in 2 hours, Fridays stay empty" | Plain SQL counts first; AI only words the summary |
| No-show guard | v1.5 | Risky bookings get an extra reminder | Rules first (late bookings, past no-shows), AI later |

**Safety rules.** The model never sees Google tokens, never writes to the database directly, and every AI or agent action is recorded in the audit log the host can read.

**How much the app depends on AI.** Little. Avasara is a booking app first; every AI feature is a shortcut on top, and the app works fully with AI switched off. AI arrives in P4, not in the showcase.

| Feature | Tokens per use (estimate) | Calls a busy host makes per day |
| --- | --- | --- |
| Paste-to-propose | about 600 in, 150 out | 1 to 5 |
| Ask-to-book (per guest search) | about 500 in, 100 out | 5 to 20 |
| Agent booking via MCP | 0 for you; the guest's own AI pays | any |

**Free tiers for your testing.** Groq's documented base limits for its gpt-oss models are 30 requests a minute and 1,000 a day, with 200,000 tokens a day; that covers roughly 300 ask-to-book searches a day across all users. Gemini's free limits are shown per project in Google AI Studio rather than on the docs page, so check yours there. Google's terms let it use free-tier prompts to improve its products, so don't send guests' personal details to a free Gemini key; send only the text the host typed.

**How the cost scales.** In self-hosted and Pages modes each host adds their own free key. In your hosted cloud, AI stays a Pro feature so free users never cost you tokens.

## API, MCP and webhooks

One versioned REST API powers the front end, the embed, the intake flow and the MCP server, so nothing has a private side door. The OpenAPI spec is generated from the code and published at `/v1/openapi.json`, with `llms.txt` for AI tools.

| Endpoint | Use |
| --- | --- |
| `GET /v1/event-types/{host}` | Public list of a host's bookable events |
| `GET /v1/slots?event=&from=&to=&tz=` | Free times for a date range |
| `POST /v1/bookings` | Create a booking (guest, answers, slot) |
| `PATCH /v1/bookings/{id}` | Reschedule or cancel with the guest's secure token |
| `POST /v1/leads` | Intake API for orgs (API key) |
| `GET /v1/bookings` | Host's bookings (API key or session) |
| `POST /v1/webhooks` | Subscribe to booking.created, booking.rescheduled, booking.cancelled, lead.created |

**Webhooks** are signed with HMAC-SHA256 and retried with back-off for 24 hours. **MCP tools** in v1: `list_event_types`, `find_slots`, `create_booking`, `cancel_booking`. **Keys** are shown once, stored hashed, scoped (read, book, leads) and revocable.

## Visual design

Dawn should feel like a well-made paper planner: warm cream, dark ink, one saffron accent, and an editorial serif for headings. The gradient appears only in the logo mark. ([Dawn mockup](https://claude.ai/artifact/KjSpVE5tqonKY4XgZDtyJi))

**Tokens**

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| paper | #FFF8EE | #17110C | Page background |
| surface | #FFFFFF | #221A14 | Cards, inputs |
| ink | #2A1A10 | #F6EBDD | Text, primary button |
| muted | #6E5A4A | #B9A693 | Secondary text |
| line | #F1D9B8 | #3A2C21 | Borders, dividers |
| saffron | #FF8A3D | #FF9A55 | Selected slot fill and the one accent per screen; text on it is always ink, never white (links and focus ring use saffron-ink #C2410C). Full contrast-checked tokens v1.1 are on the design board |
| rose | #E0457B | #F0628F | Logo gradient end only (destructive actions use danger #B8325F) |
| success | #2F7A4F | #5CB884 | Confirmed state |

**Type.** Fraunces 600 for page titles and the event name only. Instrument Sans for everything else at 15 or 16 px body, 13 px labels. Tiro Devanagari Hindi for Hindi headings; Hindi body uses Noto Sans Devanagari for legibility. Times use tabular numbers so columns line up.

**Layout.** 4 px spacing grid. 1 px borders instead of shadows. Corner radius 10 px for inputs and slots, 16 px for cards, never fully rounded pills. Left-aligned text; centred only on the confirmation screen.

**Core components:** Button (ink, outline, quiet), Input, PhoneInput with country code, DayStrip, MonthCalendar, TimeSlot, TimezonePicker, FieldBuilder row, BookingCard, EmptyState, Toast, Dialog, Tabs, Table with mobile card view, AvatarHeader, WhatsAppShare.

**Avoiding the AI-generated look.** These are the common tells and the rule that replaces each:

| Tell | Avasara rule |
| --- | --- |
| Purple or blue gradients, glowing blobs | Flat cream and ink; gradient only in the logo |
| Sparkle icons on AI features | AI features named by what they do ("Paste times"), no sparkle or magic-wand icons |
| Glass blur cards and heavy drop shadows | 1 px borders, no blur |
| Every element in a rounded card with the same radius | Lists and tables for data; cards only for things you click |
| Centred hero with "Supercharge your scheduling" | Product screenshot first, a plain one-line claim, no buzzwords |
| Emoji as icons | One icon set (Lucide, 1.5 px stroke), used sparingly |
| Inter everywhere | Fraunces + Instrument Sans pairing |
| Fake testimonials and stock-avatar logos | Real screenshots, real GitHub star count, or nothing |
| Generic placeholder copy | Real Indian and global examples: "Priya Sharma, 30-min intro call" |
| Same illustration style as every SaaS | No illustrations in v1; the Devanagari mark carries identity |

**Copy voice.** Short, plain, second person: "Pick a time", "You're booked", "Times shown in Asia/Kolkata". No exclamation marks, no "Oops!".

## Screens

v1 has 7 guest screens, 9 host screens and 3 admin screens. Guest screens are designed at 375 px first because most guests arrive from WhatsApp or Instagram on a phone.

| Area | Screen | Key elements |
| --- | --- | --- |
| Guest | Host page / link-in-bio | Photo, name, one-line bio, list of event types, social links |
| Guest | Pick a time | DayStrip on phone or MonthCalendar on desktop, TimeSlot grid, time zone line, "Ask for a time" box (AI on) |
| Guest | Your details | Host's custom form, WhatsApp opt-in |
| Guest | Confirmed | Summary, add-to-calendar, share on WhatsApp, reschedule and cancel links |
| Guest | Reschedule / cancel | Same picker; reason field |
| Guest | Confirm agent booking | One-click confirm for bookings made by an AI agent |
| Guest | Embed | The picker inside an org's own page |
| Host | Sign in and setup | Google sign-in, calendar pick, booking link name, working hours; 3 steps |
| Host | Home | Today and upcoming, share link, copy for WhatsApp, empty state with first steps |
| Host | Event types | List, create, edit: length, location, buffers, notice, limits, form builder |
| Host | Availability | Weekly hours, date overrides, holidays |
| Host | Bookings | Table with filters (upcoming, past, cancelled, source); card view on phone |
| Host | Paste to propose | Text box, preview of slots, create one-guest link |
| Host | Integrations | Google Sheet link, Drive folder, WhatsApp, AI key, API keys, webhooks |
| Host | Profile and brand | Photo, bio, accent colour, language |
| Host | Activity log | Every change, including AI and agent actions |
| Admin | Instance settings | Name, domain, email provider, sign-up on or off |
| Admin | Users | List, suspend, usage |
| Admin | Health | Background job queue, Google errors, version |

The design file for these screens should be made before coding starts, so the AI assistant builds from a fixed reference instead of inventing layouts.

## What you must do by hand

An AI assistant can write the code, docs and configs, but these steps need you: your accounts, your identity, your judgement on real devices.

- [ ] Create the GitHub organisation "avasara" (check it's free first) and the public and private repos
- [ ] Buy avasara.app or avasara.dev and point it to Cloudflare
- [ ] Create Cloudflare, Supabase and Google Cloud accounts; enable billing alerts
- [ ] Create the Google OAuth app, consent screen, privacy policy and terms pages
- [ ] Verify the domain in Google Search Console
- [ ] Record the demo video Google asks for and submit verification; answer their emails
- [ ] Review every pull request the AI writes; never merge code you haven't run
- [ ] Test on a real Android phone, an iPhone, and a desktop, in two time zones
- [ ] Book real meetings with 5 to 10 friends before the alpha
- [ ] Get a native speaker to review the Hindi text
- [ ] Write the README story and launch posts in your own voice
- [ ] Answer GitHub issues in the first weeks after launch; this is what earns stars

**Weekly rhythm that works:** one planning hour on Monday, focused build sessions with the AI, and one testing hour on Friday on real devices.

## Open questions

- [ ] Confirm the top 5 v1 features: Sheet + Drive copies, paste-to-propose, WhatsApp sharing, agent booking, link-in-bio. Suggested: keep all 5.
- [ ] Payment model for v2. Suggested: each event type is free or paid with its own price; guests pay at booking through Razorpay (UPI, India) or Stripe (elsewhere); Stripe is invite-only for new Indian accounts, so Razorpay comes first; the cloud takes no cut on the free plan.
- [ ] GitHub org "avasara" and avasara.dev or .app availability are still unchecked. Suggested: check github.com/avasara and a domain registrar before buying.
- [ ] Ship v1 in two drops (alpha, then final)? Suggested: yes, as in Effort.
- [ ] Confirm the showcase scope in Week 1 before starting day 1. Suggested: as written, with the Sheet mirror in P2.
- [ ] Read Gemini's API terms before using a free key with real user text; Groq's free key is the suggested default for testing.

## Sources

- [Stripe: accounts are invite-only in India](https://support.stripe.com/questions/stripe-accounts-are-invite-only-in-india)
- [Google: restricted scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification)
- [Google Calendar API: events.insert](https://developers.google.com/calendar/v3/reference/events/insert)
- [Drizzle ORM: SQLite](https://orm.drizzle.team/docs/get-started-sqlite)
- [Earlier evaluation: Replacing Calendly](https://claude.ai/artifact/MNpQ2NwFHxsqjdBVJaqjUp)
- [Feature backlog](https://claude.ai/artifact/UDszMW5ZXS8Zpo7Hn4RDkt)
- [Brand directions](https://claude.ai/artifact/KjSpVE5tqonKY4XgZDtyJi)
- [Supabase pricing](https://supabase.com/pricing)
- [Supabase: Sign in with Google](https://supabase.com/docs/guides/auth/social-login/auth-google)
- [Claude Pro plan](https://support.claude.com/en/articles/8325606-what-is-the-pro-plan)
- [Groq rate limits](https://console.groq.com/docs/rate-limits)
- [Gemini API rate limits](https://ai.google.dev/gemini-api/docs/rate-limits)

## Build pack (repo starter, 4 Dec 2026)

The repo is the source of truth; this doc is a readable copy. The build pack is the first commit of the repo: 35 plain markdown files, `avasara-pack.zip` in the project Library. Copy it to your computer, GitHub and one backup (see `docs/backup.md`).

- `AGENTS.md`: rules every coding agent reads first (stack, commands, 9 hard rules, token-light working style, definition of done). `CLAUDE.md`, `GEMINI.md` and `.github/copilot-instructions.md` point to it, so you can switch agents when limits hit.
- `docs/progress.md`: checklist plus a 5-line Handoff block the agent rewrites at the end of every session. This is the project memory that moves between machines and AI platforms.
- `docs/setup/day-0-accounts.md`: the clicks only you can do (GitHub, Supabase, Google Cloud OAuth, secrets).
- `docs/tasks/day-01.md` to `day-08.md`: one task per session (goal, files, rules, tests, done when, you check). `phases.md` outlines P1 to P10; the agent splits each into task files when the phase starts.
- `docs/modules/`: booking engine, sign-in and tokens, Google, data and RLS, AI, WhatsApp. Each says how it works, what can go wrong, the guard, and how to test.
- `docs/debugging.md` + `docs/errors.md`: the `?debug=1` panel (Requests, Slots with hidden-slot reasons, Google, Env), JSON logs with request ids, and AVA error codes.
- `docs/testing.md`, `docs/design.md`, `docs/architecture.md`, `docs/decisions.md`, `docs/prd.md`.

Prompt to start any task: "Read AGENTS.md, docs/progress.md and docs/tasks/day-NN.md. Reply with a plan of 5 lines or fewer, then wait for my OK."

Still to confirm: GitHub name `avasara` and the domain (placeholders until you check).
