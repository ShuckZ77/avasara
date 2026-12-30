# Progress and handoff

## Handoff (rewrite at the end of every session, 5 lines max)
- Version **v0.10.0** (28 Dec 2026), then: Avasara calendar mode behind a per-host switch (migration 0013 run 30 Dec); "My Home" redesign (sections in groups, link as main card, Google card as three feature rows with states)
- State: 354 unit, e2e + phone tour green; migrations 0001-0013 applied; Google review on hold until step 0.3 (switch everyone to the Avasara calendar)
- Next: Phase 0.2, a 30-min test with the owner (set calendar_mode = 'avasara' for rishish, reconnect, book, move, cancel); then the queue in the PM workspace plans/next-up-2026-12-22.md
- Owner setup done: Calendar, Sheets, Drive, Gmail APIs; secrets; VITE_GOOGLE_CLIENT_ID; Search Console verified; app In production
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
