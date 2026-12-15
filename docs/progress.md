# Progress and handoff

## Handoff (rewrite at the end of every session, 5 lines max)
- Last task (15 Dec): private notes on bookings (with "Last time" for returning guests), sheet written in the background with retries + "Update now" + host_notes column, own meeting link no longer lost from the sheet on move/cancel, website card on Home, button sheen
- State: 300 unit, 26 + 14 e2e, phone tour green; migrations 0001-0010 applied, **0011 waiting for the owner**: until then saving a note shows an error; everything else works
- Next: owner runs 0011, presses "Update now" on the sheet once, makes one real booking; Branding retry 16 Dec; Calendar video. Then AI step 1 (assistants find times, guest confirms by link), see plans/platform-scope.md section 7 (PM repo)
- Owner setup done: Sheets + Drive + Calendar APIs enabled, scopes freebusy + events.owned (+ drive.file optional), secrets set, VITE_GOOGLE_CLIENT_ID variable, Search Console verified
- Agent used: Claude Code (Opus 5.5), 2026-12-15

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
