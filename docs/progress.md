# Progress and handoff

## Handoff (rewrite at the end of every session, 5 lines max)
- Version **v0.10.0** (28 Dec 2026): end-to-end review fixes; host Move + ready message; Upcoming first; booking emails from the host's own Gmail; broken-calendar health alert (only when it breaks and when booking pauses) + 48-hour pause; privacy contact; jsdom 29; all Dependabot updates merged
- State: 345 unit, 28 + 14 e2e, phone tour green; migrations 0001-0012 applied; Google review: video recorded, Branding appeal + scopes go in one submission (owner)
- Next: build queue in the PM workspace plans/next-up-2026-12-22.md (guest sign-in switch, WhatsApp icon, "also email me" prompt, Microsoft phase 0, two time ranges, ...)
- Owner setup done: Calendar, Sheets, Drive, Gmail APIs; scopes freebusy, events.owned, drive.file, gmail.send; secrets; VITE_GOOGLE_CLIENT_ID; Search Console verified; app In production
- Agent used: Claude Code (Opus 5.5), 2026-12-28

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
