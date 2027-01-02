# Data, tables and RLS

Supabase Postgres. Migrations in `supabase/migrations/`, applied with `supabase db push`. From P8, Drizzle ORM keeps one schema for Postgres and SQLite.

## Schema
Migrations, in order: `0001_init.sql` (tables, checks, the `bookings_no_overlap` exclusion constraint, RLS), `0002_explicit_grants.sql` (exact rights per role; new Supabase projects grant nothing by default), `0003_host_actions.sql` (`complete_setup`, `save_hours`, `set_days_off`: multi-row saves as one transaction, SECURITY INVOKER so RLS still applies). The full list, in plain words: `docs/database-changes.md`. Never edit an applied migration; add a new one. Applied to the live project (ref `osltydpcgirnqtygvcxa`) by hand in the SQL editor so far. `supabase/migrations/schema.test.ts` runs all of them in real Postgres (PGlite, developer-only) under both the old and new Supabase default grants.

## Stores (adapters)
Every screen talks to one contract, `DataStore` (`apps/web/src/data/store.ts`); screens never import an adapter.

| Adapter | When | Notes |
| --- | --- | --- |
| `LocalStore` (`data/local-store.ts`) | Now (default) | Whole model in this browser: **IndexedDB via Dexie** (`data/backend.ts`, database `avasara`), with a localStorage JSON fallback where IndexedDB is missing. Tables and columns are identical to the SQL (`data/rows.ts`). Bookings are re-checked and written in one transaction (no double booking across tabs). Guest link tokens stored only as SHA-256 hashes. Seeded with the sample host. See it at `#/db`. |
| `SupabaseStore` (`data/supabase-store.ts`) | `VITE_DATA_STORE=supabase` + URL + publishable key (`data/config.ts`) | Shared database. supabase-js loads on first use (own `supabase-` chunk, 60 KB budget). Google sign-in: Google's own button (`components/auth/GoogleSignInButton.tsx`, `lib/google-identity.ts`) returns an ID token to our page, then `signInWithGoogleIdToken` (nonce-checked); fallback: redirect with PKCE, finished by `lib/auth-redirect.ts` before the router starts. Host account = one request (embedded joins). Multi-row saves call the 0003 functions. Host reads retry on network loss (supabase-js); errors map to AVA codes (`toAvaError`). **Guests never load supabase-js:** public page, free times / booking / manage link via plain fetch to the server functions; reads retry 3x, a booking is never retried. One try may take 10 seconds (reads) or 25 (changes), then it counts as no connection; after a lost answer to a change the page looks at the saved booking, or says it does not know, instead of guessing. Once a meeting has started, both stores refuse a guest's move or cancel (AVA-3010); after the host's time limit too (AVA-3011), except "I can't come" (`guestCancel` and `cancelAttending` with `cantCome`). |
| SQLite (Drizzle) | P8 Docker | One schema for Postgres and SQLite. |

Server functions (`supabase/functions/`, Deno, service role, deployed with `--no-verify-jwt` because guests are anonymous): `slots`, `book`, `manage`. Logic in `_shared/booking-api.ts` (validated input, shared `core/scheduling.ts` re-check, 128-bit link token stored as SHA-256, constant-time compare, overlap -> AVA-3001), HTTP in `_shared/http.ts` (CORS for our sites, POST only, 16 KB (five long answers), AVA -> HTTP status, JSON logs without personal data), database in `_shared/db.ts`. `0005` gives service_role exactly: read host setup, insert/move/cancel bookings, append analytics.

Health and monitoring: `health` function (public, no data) runs one tiny database read and answers `{ ok, db, ms, limits, botCheck, calendars }` (`calendars` is only `ok` or `broken`, plus `calendarsAlert` when the owner should be emailed now; never how many or whose); `.github/workflows/health.yml` calls it, the live site and the `slots` API every 6 hours. A failure emails the repo owner (GitHub), and the read keeps the free project from pausing. Request logs: Supabase dashboard -> Edge Functions -> Logs (JSON lines with requestId, status, code, ms; no personal data; ~1 day retention on Free).

Shared input rules (`data/rules.ts`) and messages (`data/errors.ts`) are used by both adapters, so local and cloud accept exactly the same input.

No two-way sync: bookings need one shared source of truth to prevent double booking. When a host first connects Supabase, a one-time "import my local setup" copies their profile, hours and meeting types.

Host side of the contract: `currentHost`, `signIn` (local: a test host in this browser; Supabase: Google), `signOut`, `isHandleAvailable`, `completeSetup` (link name + hours + first meeting in one step), then editing: `saveProfile` (incl. link-name change), `saveEventType` (create/update/pause), `deleteEventType` (pauses instead if bookings exist), `saveHours` (ranges of one day may touch, not overlap: `badHours` in `data/rules.ts`; the screens sort them by day and start), `setDaysOff` (single dates; the Hours page adds them from one date to another and shows dates in a row as one, `lib/days-off.ts`); bookings: `exportMyData` and `deleteMyAccount` (`docs/modules/auth-and-tokens.md`); bookings again: `listMyBookings` (own only), `cancelBooking` (status -> cancelled; the time is free again), `markAttended` (came, didn't come, or no mark). `answers`, `attended` and `lateCancel` of a booking are missing below 0016. Guest side (no account): `getGuestBooking`, `guestCancel`, `guestReschedule` with the secret token from the manage link `#/b/<id>/<token>`; only its SHA-256 hash is stored; reschedules are re-checked like new bookings. Link-name rules live in `core/model.ts` (`handleProblem`, reserved words).

Shared types: `core/model.ts` (Profile, EventType, Availability, PublicHost, AvasaraError).

## How it works

| Table | Holds | Guest (anon) | Host (authenticated) | Server functions (service_role) |
|---|---|---|---|---|
| `profiles` | Name, link name, headline, place, time zone, role | No (the `slots` function sends one page at a time) | Own row; can't change `role` | Read |
| `event_types` | Meeting settings, active flag. From 0016 also the time limit for changes and the host's questions (jsonb, at most 5; hosts write it themselves, so always read it through `questionsFrom()`), and whether guests must sign in with Google (`guest_google`) | No (`slots` sends the active ones, a fixed list of fields: `publicType`) | Own: read/write (cap 50) | Read |
| `availability_weekly` / `availability_overrides` | Hours and days off | No | Own: read/write via functions (caps 50/400) | Read |
| `bookings` | Guest details, UTC times, status, hash of the guest's link token. From 0016 also the answers (the question as the guest saw it, and the answer), the time limit at the moment of booking, `late_cancel`, `attended`, `coming_start` (the start the guest said yes to) and `guest_verified` (Google proved the email) | No | Own: read (no token hash), cancel, and mark who came with `mark_attended()` | Insert, move, cancel (no delete; answers never change) |
| `events` | Privacy-first analytics | No | No | Insert only |
| `meeting_details` | Own meeting link, invite words (0009) and the address of an in-person meeting (0015). Separate, so a guest's page can't include them by mistake: it only says `has_address`. People who booked get them from `book`, `manage` and "I'm attending". A meeting on the host's own link is called "Zoom", "Microsoft Teams" or "Online link" in `event_types.meeting` (`core/place.ts` names it from the link); code asks `usesOwnLink()`, never for one name. If this table can't be read, the app marks each meeting `detailsUnknown`: it never calls them missing, and never saves over them | No | Own: read/write | Read |
| `booking_notes` | The host's private note per booking (0011). Separate, so no guest function can pass it on | No | Own: read | Read and write (`host-actions`) |
| `api_keys` | API keys: name, access, first letters, hash (0010) | No | Own: see (not the hash), remove; make through `create_api_key()` | Only through `use_api_key()` |
| `retired_handles` | Link names given up, kept 12 months for their last owner, 5 per host (0015) | No | No; the name check is `handle_taken()` | No |
| `push_devices` | Devices for booking alerts (0015), see [alerts.md](alerts.md) | No | No | Read and write |
| `rate_limits` | Attempt counters with hashed keys (0008) | No | No | Only through `take_limits()` |

RLS is on for every table; policies use `(select auth.uid())`. Exact rights per role: migrations 0002, 0004, 0005, tested under both old and new Supabase default grants (`schema.test.ts`). Planned: an encrypted `google_tokens` table (service role only) with the Calendar connector.

## Before a migration is run
The code works before and after each new file (from 0015):
- **Server:** selects whole rows, so a new column is simply there or not. Guests get a fixed list of fields, never the row. A missing function (`PGRST202`) falls back to the old way.
- **Web:** signed-in pages ask `store.schema()` once per visit (`hooks/useSchema.ts`): 14 when `schema_version()` is missing. Below 15, or no answer: the address field is hidden and nothing about it is sent. Guests never ask.
- **0016** (questions, time limit, came or not, "Still coming?", guests' Google sign-in): below 16, or no answer, those settings are hidden. The server looks at the rows it has read: `change_notice_min` in the meeting type, `coming_start` in the booking. Only when they are there does it write the new columns (`booking-api.ts`), so before 0016 every insert and update is the same as it always was.
- **0017** (more busy calendars): `my_google_status` has a new column, `busy_calendars` (how many). Missing: the setting is hidden. The server reads the whole `google_tokens` row.

## What can go wrong

| Risk | Example | Guard |
|---|---|---|
| Missing RLS or broad grants | New table readable with the public key | Default privileges revoked (0004); every migration grants explicitly; schema tests |
| The list of hosts is downloaded | Reading profiles with the public key | No public view or table (0015, tested) |
| Guest data leak | Booking page sees other guests | Guests only get free start times from `slots` |
| Secret key in the browser | A `VITE_` variable holds `sb_secret_` | Build fails; `data/config.ts` refuses it at startup |
| Free-tier pause | No activity for a week | 6-hourly health check (`.github/workflows/health.yml`) |
| Abuse by a signed-in user | Loop inserts to fill the database | Per-host row caps (0004) |
| Handle squatting / route clashes | `/u/admin` | Reserved list in `core/model.ts` = SQL check (tested to match) |

## How to test

- `pnpm test`: schema tests run every migration in real Postgres (PGlite) as guest, host and server.
- Live, with only the public key: every table answers 401, `event_types` too, and `public_profiles` answers 404. Before 0015 is run, those two still answer 200 (see the playbook's attack checklist).
- Manual: open a booking page signed out; the network tab shows only free start times.
