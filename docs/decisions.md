# Decision log

Append new decisions at the bottom: date, decision, why. Never delete; mark superseded ones.

| Date | Decision | Why |
| --- | --- | --- |
| 2026-12-03 | Name: Avasara | Sanskrit "the right moment"; npm name free; .com taken, use .app/.dev |
| 2026-12-03 | MIT core public; cloud-only extras (billing, multi-tenant admin, abuse controls) private | Stars + a business later |
| 2026-12-03 | Any Google account can sign in | Public product, not team-only |
| 2026-12-03 | Database first (Postgres/SQLite); Google Sheet is a mirror | Sheets API ~300 writes/min per project, no locking |
| 2026-12-03 | SQL with Drizzle-compatible schema; SQLite standalone, Postgres cloud | Relational bookings + overlap guard |
| 2026-12-03 | Brand: Dawn (cream, saffron, rose, ink; Fraunces + Instrument Sans; Devanagari mark) | Warm, distinctive, not AI-generic |
| 2026-12-03 | English + Hindi, i18n-ready | India-first, community translations |
| 2026-12-03 | Payments deferred to v2 | Focus; Stripe is invite-only for new Indian accounts, so Razorpay first later |
| 2026-12-03 | Front end: React + Vite + Tailwind + shadcn/ui | Largest contributor pool, static hosting |
| 2026-12-03 | Email: Calendar invite + host's Gmail send-only; never read inbox | Avoid Google restricted scopes and audits |
| 2026-12-03 | AI in v1: paste-to-propose, ask-to-book, MCP agent booking; bring your own key | Useful on day one, no data needed |
| 2026-12-03 | Showcase first on GitHub Pages + Supabase; Docker, Apps Script, cloud later; nothing dropped | Ship in 1.5 weeks |
| 2026-12-03 | Scopes: calendar.freebusy + calendar.events.owned (MVP); gmail.send P1; drive.file P2 | Narrowest that work |
| 2026-12-04 | Headline: own-Google data + WhatsApp-first + AI can book | All three differentiators |
| 2026-12-04 | Repo docs are the source of truth; Claude Doc is a refreshed copy; local + GitHub + backup | Portable across machines and AI platforms |
| 2026-12-04 | Agents: mix (AGENTS.md + pointer files + handoff in progress.md) | Switch when plan limits hit |
| 2026-12-04 | Debug panel + JSON logs with requestId + AVA- error codes | Fast diagnosis, fewer tokens guessing |
| 2026-12-04 | One short doc per module; one task file per step | Agents load only what they need |
| 2026-12-04 | Lean tests: Vitest core + 1 Playwright booking test in CI | Catch time-zone and double-booking regressions |
| 2026-12-04 | Hallmark (nutlope/hallmark) as optional design auditor and landing-page generator, not for app screens | Anti-AI-look checks; outputs HTML not React |
| 2026-12-04 | Dawn tokens v1.1 after a WCAG contrast check: ink (not white) text on saffron; new saffron-ink for links and focus; line-strong for input borders; darker warning; danger replaces rose for destructive actions | First mockup's white-on-saffron was 2.35:1 and failed; see `docs/design-board.html` |
| 2026-12-13 | pnpm workspace: root `package.json` + `apps/web`; root scripts forward to the web app | Matches the folder map in AGENTS.md; room for `supabase/` and later packages |
| 2026-12-13 | Dark mode follows `prefers-color-scheme` only (no `.dark` class, no `next-themes`) | Design board: "follows the phone's setting; no toggle in v1"; one fewer dependency |
| 2026-12-13 | New alias token `--on-saffron` = `#2A1A10` in both modes | Dark-mode ink is cream and gives 1.78:1 on saffron; the board hard-codes #2A1A10 on saffron (7.98:1 in dark). Not a new colour |
| 2026-12-13 | shadcn/ui (radix-nova) themed onto Dawn: rings and backdrop blur replaced with 1 px borders, 2 px saffron-ink focus outline, 40% disabled, toast via `sonner` (shadcn's current toast) | design.md rules: borders not shadows, no glass blur |
| 2026-12-13 | jsdom pinned to ^26 for tests | jsdom 31 needs Node ≥22.22; local machine has 22.13 |
| 2026-12-13 | Light mode = Dawn with royal accents (maroon links/emphasis/focus, gold decorative lines); dark mode = Royal (maroon-black, gold action) | Owner's direction after comparing Dawn vs Royal; keeps Dawn's friendliness by day, premium feel at night |
| 2026-12-13 | Light / Dark / System theme switcher in the header; choice saved per device; pre-paint script prevents a flash | Owner asked for a mode switcher; supersedes "no toggle in v1" |
| 2026-12-13 | Tokens v1.2: `saffron*` renamed to semantic `action*`, `accent-ink`, `gold`, `gold-ink`; rose removed; logo maroon tile with gold अ | Same token must mean saffron in light and gold in dark |
| 2026-12-13 | Body/UI font Poppins (replaces Instrument Sans); Fraunces kept for big headings | Owner's request for clearer text; Poppins includes Devanagari for Hindi |
| 2026-12-13 | Landing: hero entrance runs without JS; below-fold sections reveal once on scroll; cards lift on hover; no parallax or looping motion | More fluid feel without hurting low-end phones or motion-sensitive users |
| 2026-12-13 | Don't headline "open source" on the page; mention it once in the footer with a GitHub link to the real repo | Owner wants neutral positioning |
| 2026-12-13 | Google for the MVP; Microsoft 365 (Outlook + Teams, work/school accounts) as a later phase; core is provider-neutral via `CalendarProvider` (`core/calendar.ts`) | Audience is mostly Google; Teams links are unreliable on personal Microsoft accounts and many company tenants need IT admin consent. Abstraction now makes Microsoft an add-on, not a rewrite |
| 2026-12-13 | Guest time zone = device setting (Intl) with a city-search override; no country picker, no IP lookup | Countries span several zones; IP needs a paid third party, is slower, wrong on VPN/mobile, and is personal data |
| 2026-12-13 | Times grouped Morning/Afternoon/Evening, max 6 shown + "Show more" | Choice overload with 12+ buttons; proven local pattern (Practo) |
| 2026-12-13 | Demo booking page /u/priya runs on sample data + localStorage until Supabase exists; banner says so | Lets anyone try the full guest flow now; honest about being a demo |
| 2026-12-13 | Body/UI font Plus Jakarta Sans (replaces Poppins); minimum text size 12 px | Owner preferred it in a 5-font side-by-side; crisper and more compact than Poppins (Poppins was widest, I/l alike). No Devanagari, so Hindi pairs with Noto Sans Devanagari |
| 2026-12-13 | Keep Morning/Afternoon/Evening tabs (not "Suggested + sectioned list") | Owner's choice after the competitor comparison; familiar pattern for Indian users (clinic/travel apps). Revisit with funnel data |
| 2026-12-13 | Playwright for end-to-end tests (dev dependency), using installed Chrome; runs in CI before every deploy | Owner approved after a demo; catches broken flows and layout issues unit tests miss (it found the phone layout gap) |
| 2026-12-13 | Footer: removed the words "Made in India"; the waving India flag stays | Owner's request (the flag was removed by mistake in 218e8e8 and restored) |
| 2026-12-13 | Part-of-day tabs: compact one-line pills, no slot counts, tinted with the light of the time of day (gold/saffron/rose from brand hues) | Owner found "Morning 5" unclear and the range version too wide; tints reinforce "the right moment" without new colours; range kept for screen readers |
| 2026-12-13 | Own privacy-first analytics (typed events, no cookies, no personal data, honours Do Not Track), local now, Supabase events table later; funnel at #/stats | Decisions so far were unmeasured; third-party analytics would contradict "your data stays yours" and add cookies/consent |
| 2026-12-13 | DataStore contract with adapters: LocalStore now (browser), Supabase next, SQLite/Drizzle for Docker; no two-way sync, one-time import on connect | Build every flow now without accounts; connectors swap by config; sync would not prevent double booking |
| 2026-12-13 | Databases: Supabase Postgres (cloud), SQLite (self-host), Drizzle for one schema; no browser DB library for local mode (PGlite rejected: several MB) | Lightweight, actively maintained, one schema across targets |
| 2026-12-13 | Route-level code splitting + lazy zone picker + toasts only on sign-in; CI size budget (entry ≤ 100 KB, chunk ≤ 40 KB gzip) | Bundle had grown to 141 KB; booking page now about 114 KB |
| 2026-12-13 | Host setup = 3-step wizard (link name with live check → hours with presets → first meeting), then Home with the link first (copy, WhatsApp, open) | Shortest path to activation: a working link in under 2 minutes; the link is the product |
| 2026-12-13 | Local-mode sign-in creates a test host in this browser, clearly labelled; Google sign-in replaces it with Supabase | Build and test every host flow now without accounts; honest about limits |
| 2026-12-13 | Host sign-in: Google + one-time email link at launch; Microsoft with the Outlook/Teams phase; no GitHub login or passwords for hosts | Covers Gmail users and people who avoid Google; GitHub is not our audience; passwords add risk |
| 2026-12-13 | Identity (login) and connectors (calendar, video, notifications, Sheet) are separate; one dashboard whatever the login | Hosts can mix (email login + Google Calendar); simpler mental model |
| 2026-12-13 | Google Sheet = mirror of the database, not the database; Sheets-only stays an optional self-host mode later | Sheets has no transactions (double bookings), tight quotas, high setup friction; mirror keeps the "your data in your Google" promise |
| 2026-12-13 | Instance admin: hosted = secrets in server settings; self-hosted = first account becomes admin | Never expose secrets in pages; standard pattern (WordPress, Ghost, Cal.com) |
| 2026-12-13 | Lite link: evaluate with a one-pager before building | It changes the product's front door |
| 2026-12-13 | Local mode on Dexie (IndexedDB, ~30 KB), tables identical to the SQL schema; JSON fallback; PGlite only in tests to verify the SQL | Owner approved; real tables, indexes, versioned schema, transactions; PGlite (~5.5 MB) too heavy for users |
| 2026-12-13 | Database page at #/db (local data only) | Owner wanted to see tables, schemas and rows |
| 2026-12-13 | Database security: role changes only by the server (trigger + column grants), guests read a public_profiles view, hosts update booking status only, analytics only via a server function, tighter checks | Independent security review found privilege escalation (critical) and over-broad access before Supabase went live |
| 2026-12-14 | Before first apply to Supabase: public_profiles view made read-only for browser roles (critical: default grants let anyone edit/delete hosts through it), hosts may only cancel, policies use (select auth.uid()), one SELECT policy per table, FK index, extension in its own schema, fixed search_path, no TRUNCATE | Full re-read against Supabase's linter and default grants; each fix has a test that failed first |
| 2026-12-14 | Explicit grants for anon/authenticated (0002), schema tests run under both old and new Supabase default grants; applied migrations are never edited | Live check showed new projects (after 30 May 2026) grant nothing by default: secure but the app could not work. Explicit grants give the same rights under both defaults |
| 2026-12-14 | Google sign-in before email magic link; @supabase/supabase-js approved; lazy-loaded into its own chunk (60 KB budget, cloud mode only); PKCE flow; multi-row host saves as SECURITY INVOKER functions; CI uses repository variables and builds the published copy last | Supabase's default email only reaches project members and free senders need a domain (deferred); hosts need Google for the calendar anyway. PKCE keeps tokens out of URLs and avoids clashing with #/ routes |
| 2026-12-14 | Security review fixes (0004 + build): per-host row caps by trigger (50 meeting types, 50 hour ranges, 400 days off); hosts can't read the manage-link hash; future tables/sequences/functions get no browser rights (function EXECUTE revoked from PUBLIC globally); build fails on a secret key; clickjacking guard (no framing; revisit for an embed widget) | Independent review: any Google user could fill the free database; a mis-set CI variable would publish a secret before the app could object |
| 2026-12-14 | Demo moves to /demo and always runs on sample data in the visitor's browser (own store via context), so the live cloud site keeps a working demo; real links stay real. Guest functions on Supabase Edge Functions (not SQL functions, not a separate server) | SQL would mean a second copy of the scheduling rules and can't call Google Calendar; a separate server adds a platform and duplicates secrets |
| 2026-12-14 | Trial Cloudflare Pages next to GitHub Pages (same repo, same CI): clean links via VITE_ROUTER=path + VITE_BASE=/, real security headers from a generated _headers file (incl. frame-ancestors), manage token kept after '#' (/b/<id>#<token>). GitHub Pages copy unchanged | GitHub Pages can't serve the app for any path (needs #), Vercel Hobby is non-commercial; Cloudflare is free with unlimited static traffic and fast in India. Move once, early, before links spread and before Google verification ties to a domain |
| 2026-12-13 | Client hardening: self-hosted fonts (no Google requests), CSP meta on builds, referrer policy, #/db dev-only, .ics injection-proof, form maxLength = DB limits, crypto session ids | Security review findings 4-11; privacy (GDPR/DPDP) and defence in depth |
| 2026-12-13 | CI hardening: least-privilege permissions, actions pinned to SHAs, pnpm audit step, Dependabot, SECURITY.md | Supply-chain safety for an open-source repo |
| 2026-12-14 | Host area: one shell (guard + menu) with Home, Meetings, Hours, Profile; deleting a booked meeting pauses it; at least one meeting stays active; changing the link name warns that the old link stops working | Keep history and guests' bookings safe; avoid hosts accidentally breaking their page |
| 2026-12-14 | Dependabot: skip jsdom major updates until local Node >= 22.22; review major action bumps (setup-node v7) by hand | jsdom 31 breaks tests on Node 22.13 |
| 2026-12-14 | Guest manage link #/b/<id>/<token>: token after #, hash-only storage, reschedule re-checked, analytics record /b/:id only | Gold standard (reschedule/cancel without an account) with privacy: token never sent to servers or logged |
| 2026-12-14 | Privacy Policy + Terms in plain language (#/privacy, #/terms) written from actual data handling, incl. Google API Limited Use statement; consent lines at sign-in and booking | Required for Google verification and DPDP notice; owner to have a lawyer review before public launch |
