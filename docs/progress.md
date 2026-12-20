# Progress and handoff

## Handoff (rewrite at the end of every session, 5 lines max)
- Last task (21 Dec): end-to-end review fixes; health check + 48-hour pause for a broken Google connection; host can Move a booking (+ ready message to the guest); Home shows Upcoming first; booking emails from the host's own Gmail (code done, off until 0012 is run)
- State: 336 unit, 28 + 14 e2e, phone tour green; migrations 0001-0012 applied (0012 on 21 Dec); Gmail API + gmail.send scope set by the owner; store chunk budget 42 KB
- Next: build the host's "guests sign in with Google to book" switch, then the real WhatsApp icon (PM workspace plans/next-up-2026-12-22.md). Owner: turn on booking emails and test with a second Gmail; one video for Calendar + Gmail. Follow-up: keep the demo's local store out of the live bundle
- Owner setup done: Sheets + Drive + Calendar APIs enabled, scopes freebusy + events.owned (+ drive.file optional), secrets set, VITE_GOOGLE_CLIENT_ID variable, Search Console verified
- Agent used: Claude Code (Opus 5.5), 2026-12-21

## What is built
- [x] MVP (days 1-8): setup, booking page, real accounts, Google Calendar + Meet, bookings list, tests and CI
- [~] P1 Booking polish: move/cancel links, days off, limits, bot check, one-tap reminders. Missing: automatic reminders, choosing which calendars count as busy
- [~] P2 Your data in Google: bookings sheet. Missing: email copies in Drive
- [~] P3 Share anywhere: QR code, share texts, tagged links. Missing: form questions, previews per host
- [ ] P4 AI helpers · [~] P5 Open API (embed, REST API, keys and docs built; webhooks and form questions open) · [ ] P6 AI agents (MCP) · [~] P7 Launch polish (guides and SEO done; Hindi, Google review open) · [ ] P8 Docker · [ ] P9 Sheets-only · [ ] P10 Hosted cloud

The files in `tasks/` (days 1-8) are history: they describe the plan of 13 Dec, not today's code.

## Phase review log
| Phase | Date done | Docs reviewed | Notes |
| --- | --- | --- | --- |
