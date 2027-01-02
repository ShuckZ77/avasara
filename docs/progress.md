# Progress and handoff

## Handoff (rewrite at the end of every session, 5 lines max)
- Version **v0.10.0**, then 2 Jan 2027: audit fixes; P1, P2 and the new front page; P3 to P5: two ranges a day, days off from-to, time limit with "I can't come", "Removed in Google", own questions, Came / Didn't come, Today and tomorrow, Offer times, Book next, calendar file alarm; P6: "Still coming?" link and guest sign-in with Google, per meeting; last check of the whole app done (security, pages, words, search)
- State: unit, e2e, clean-link e2e and phone tour green; migrations 0001-0015 applied, **0016 waits for the owner** (`docs/database-changes.md`; until then questions, limit, marks, "Said yes" and the guest sign-in switch stay hidden). `VAPID_KEY` is set; alerts not yet tried on real phones
- Next: a trial with 3 to 5 hosts. Open: the guest sign-in needs one real try on Android, iPhone and inside WhatsApp; "Removed in Google" and the sheet's answers column need one try with a real Google account; the alarm on a real iPhone. Owner: 0016, backup secrets, Cloudflare Functions "Fail open", turn off Supabase's database audit log
- Owner setup done: Calendar, Sheets, Drive APIs; secrets; VITE_GOOGLE_CLIENT_ID; Search Console verified; app In production
- Agent used: Claude Code (Opus 5.6), 2027-01-02

## What is built
- [x] MVP (days 1-8): setup, booking page, real accounts, Google Calendar + Meet, bookings list, tests and CI
- [~] P1 Booking polish: move/cancel links, days off, limits, bot check, one-tap reminders. Missing: automatic reminders, choosing which calendars count as busy
- [~] P2 Your data in Google: bookings sheet. Missing: email copies in Drive
- [~] P3 Share anywhere: QR code, share texts, tagged links. Missing: form questions
- [ ] P4 AI helpers · [~] P5 Open API (embed, REST API, keys and docs built; webhooks and form questions open) · [ ] P6 AI agents (MCP) · [~] P7 Launch polish (guides and SEO done; Hindi, Google review open) · [ ] P8 Docker · [ ] P9 Sheets-only · [ ] P10 Hosted cloud

The files in `tasks/` (days 1-8) are history: they describe the plan of 13 Dec, not today's code.

## Phase review log
| Phase | Date done | Docs reviewed | Notes |
| --- | --- | --- | --- |
