# Progress and handoff

## Handoff (rewrite at the end of every session, 5 lines max)
- Version **v0.10.0**, then 30 Dec: Phase 0.1-0.3 (Avasara calendar for everyone, non-sensitive permissions only); 2 Jan 2027: full audit and its bug fixes (calendar retries, lost answers, clearer errors, privacy text)
- State: unit, e2e, clean-link e2e and phone tour green; migrations 0001-0014 applied; **0015 is built, run it after the release** (`docs/database-changes.md`). P1a, P1b and P1c are built but not released (breaks both ways, security fixes, release job split, privacy page; address for in person, old link names kept, no public host list; Zoom and Teams by name, also in setup): watch the first CI run of the new `release` job
- Next: owner adds two backup secrets (0.4 is built), then the rest of P1 (status page, first-day gaps); build order in the PM repo, `docs/avasara-plan.html`
- Owner setup done: Calendar, Sheets, Drive APIs; secrets; VITE_GOOGLE_CLIENT_ID; Search Console verified; app In production
- Agent used: Claude Code (Opus 5.6), 2027-01-02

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
