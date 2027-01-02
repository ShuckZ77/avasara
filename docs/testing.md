# Testing


## Automated (runs in GitHub Actions on every push)
- **Unit (Vitest)** for `_shared/core`: slot engine and booking rules. Must cover:
  - Host in Asia/Kolkata, guest in America/New_York across the US DST change (March and November).
  - Buffers before/after overlapping a busy block.
  - Minimum notice and past times hidden.
  - Daily cap reached.
  - All-day busy event.
  - Event length not dividing evenly into the window.
- **End-to-end (Playwright), now running:** `e2e/booking.spec.ts`, run with `pnpm e2e` locally and in CI on every push. Phone (Pixel 7) and desktop sizes, installed Chrome (`channel: chrome`), against the production build under `/avasara/`; fails on any console error. Covers landing + demo card, a full booking on /u/priya, dark mode remembered, unknown links.
- **Fixed time for e2e:** every spec imports `test` from `e2e/fixtures.ts`, which pins the browser clock to Mon 4 Jan 2027 09:00 and the zone to Asia/Kolkata. Never use the real clock in a test (a reschedule test failed in the late afternoon once today's slots ran out; CI runs in UTC). Use `NOW` from the fixture for date maths.
- **End-to-end later (with Supabase)**: open a test host's page, pick the first free slot, fill the form, confirm, see the confirmation screen. Runs against a dedicated test Supabase project with a fake Google. Never call real Google in CI.

- **Database schema** (`supabase/migrations/schema.test.ts`): the real migration SQL in PGlite (Postgres in WebAssembly, dev-only): tables + RLS on, link-name rules, no-overlap constraint, guest/host access.
- **StrictMode in component tests**: booking page tests render inside `<StrictMode>` like the app, which catches mount/unmount bugs.
- **Phone tour** (`pnpm tour`, run by hand after major changes): every key screen on iPhone and Android, plus My Home, Bookings and Meetings at tablet width (768 px). Fails on sideways scrolling, page errors and squashed circles.
- **Cloud-only screens** (connecting Google, the Next step card's Google states) have unit tests with a fake server (`Setup.test.tsx`, `NextStep.test.tsx`); the browser tests run without a server and can't show them.
- **Cloudflare function:** unit tests in `lib/link-preview.test.ts`; each release also tries the real thing on https://check.bookavasara.pages.dev before going live (`deploy.yml`).
- **Privacy and terms dates** (`pages/legal/Privacy.test.tsx`): the "Last updated" date on the page must equal `updated` in `lib/seo.ts` (the sitemap). Change both together.
- **Bundle budget** (`pnpm check:bundle`, in CI): gzip size of the shared entry chunk ≤ 100 KB and each page chunk ≤ 40 KB. Every page is its own lazy chunk.

## Manual (you, per task)
Each task file ends with "You check". Do them on a real phone at least once per day.

## Before each phase ends
- Book from Android and iPhone, in two time zones.
- Try two quick clicks on the same slot from two devices.
- Revoke Avasara in your Google account settings and confirm the "Reconnect Google" banner.
- Run Hallmark's lint on the built pages (optional, see design.md).
