# Progress and handoff

## Handoff (rewrite at the end of every session, 5 lines max)
- Version **v0.10.0** (28 Dec 2026), then 30 Dec: My Home redesign; Avasara calendar (0.1), owner's live test passed (0.2); **Phase 0.3 built**: every host on the Avasara calendar, non-sensitive permissions only, booking emails removed, host-chosen Google reminders, invite "Reschedule or cancel" link
- State: 350 unit, e2e + phone tour green; migrations 0001-0013 applied, **0014 waiting for the owner** (run after the code is live)
- Next (owner): run 0014; remove events.owned and gmail.send from Google Cloud Data Access; reply to Google's review (draft in PM plans/). Then 0.4 nightly backups + restore test
- Owner setup done: Calendar, Sheets, Drive APIs; secrets; VITE_GOOGLE_CLIENT_ID; Search Console verified; app In production
- Agent used: Claude Code (Opus 5.5), 2026-12-30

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
