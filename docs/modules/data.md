# Data, tables and RLS

Supabase Postgres. Migrations in `supabase/migrations/`, applied with `supabase db push`. From P8, Drizzle ORM keeps one schema for Postgres and SQLite.

## Schema
Migrations, in order: `0001_init.sql` (tables, checks, the `bookings_no_overlap` exclusion constraint, RLS), `0002_explicit_grants.sql` (exact rights per role; new Supabase projects grant nothing by default), `0003_host_actions.sql` (`complete_setup`, `save_hours`, `set_days_off`: multi-row saves as one transaction, SECURITY INVOKER so RLS still applies). Never edit an applied migration; add a new one. Applied to the live project (ref `osltydpcgirnqtygvcxa`) by hand in the SQL editor so far. `supabase/migrations/schema.test.ts` runs all of them in real Postgres (PGlite, developer-only) under both the old and new Supabase default grants.

## Stores (adapters)
Every screen talks to one contract, `DataStore` (`apps/web/src/data/store.ts`); screens never import an adapter.

| Adapter | When | Notes |
| --- | --- | --- |
| `LocalStore` (`data/local-store.ts`) | Now (default) | Whole model in this browser: **IndexedDB via Dexie** (`data/backend.ts`, database `avasara`), with a localStorage JSON fallback where IndexedDB is missing. Tables and columns are identical to the SQL (`data/rows.ts`). Bookings are re-checked and written in one transaction (no double booking across tabs). Guest link tokens stored only as SHA-256 hashes. Seeded with the sample host. See it at `#/db`. |
| `SupabaseStore` (`data/supabase-store.ts`) | `VITE_DATA_STORE=supabase` + URL + publishable key (`data/config.ts`) | Shared database. supabase-js loads on first use (own `supabase-` chunk, 60 KB budget). Google sign-in: Google's own button (`components/auth/GoogleSignInButton.tsx`, `lib/google-identity.ts`) returns an ID token to our page, then `signInWithGoogleIdToken` (nonce-checked); fallback: redirect with PKCE, finished by `lib/auth-redirect.ts` before the router starts. Host account = one request (embedded joins). Multi-row saves call the 0003 functions. Host reads retry on network loss (supabase-js); errors map to AVA codes (`toAvaError`). **Guests never load supabase-js:** public host via plain fetch to PostgREST, free times / booking / manage link via plain fetch to the server functions; reads retry 3x, a booking is never retried. One try may take 10 seconds (reads) or 25 (changes), then it counts as no connection; after a lost answer to a change the page looks at the saved booking, or says it does not know, instead of guessing. Once a meeting has started, both stores refuse a guest's move or cancel (AVA-3010). |
| SQLite (Drizzle) | P8 Docker | One schema for Postgres and SQLite. |

Server functions (`supabase/functions/`, Deno, service role, deployed with `--no-verify-jwt` because guests are anonymous): `slots`, `book`, `manage`. Logic in `_shared/booking-api.ts` (validated input, shared `core/scheduling.ts` re-check, 128-bit link token stored as SHA-256, constant-time compare, overlap -> AVA-3001), HTTP in `_shared/http.ts` (CORS for our sites, POST only, 8 KB, AVA -> HTTP status, JSON logs without personal data), database in `_shared/db.ts`. `0005` gives service_role exactly: read host setup, insert/move/cancel bookings, append analytics.

Health and monitoring: `health` function (public, no data) runs one tiny database read and answers `{ ok, db, ms, limits, botCheck, calendars }` (`calendars` is only `ok` or `broken`, plus `calendarsAlert` when the owner should be emailed now; never how many or whose); `.github/workflows/health.yml` calls it, the live site and the `slots` API every 6 hours. A failure emails the repo owner (GitHub), and the read keeps the free project from pausing. Request logs: Supabase dashboard -> Edge Functions -> Logs (JSON lines with requestId, status, code, ms; no personal data; ~1 day retention on Free).

Shared input rules (`data/rules.ts`) and messages (`data/errors.ts`) are used by both adapters, so local and cloud accept exactly the same input.

No two-way sync: bookings need one shared source of truth to prevent double booking. When a host first connects Supabase, a one-time "import my local setup" copies their profile, hours and meeting types.

Host side of the contract: `currentHost`, `signIn` (local: a test host in this browser; Supabase: Google), `signOut`, `isHandleAvailable`, `completeSetup` (link name + hours + first meeting in one step), then editing: `saveProfile` (incl. link-name change), `saveEventType` (create/update/pause), `deleteEventType` (pauses instead if bookings exist), `saveHours`, `setDaysOff`; bookings: `listMyBookings` (own only), `cancelBooking` (status -> cancelled; the time is free again). Guest side (no account): `getGuestBooking`, `guestCancel`, `guestReschedule` with the secret token from the manage link `#/b/<id>/<token>`; only its SHA-256 hash is stored; reschedules are re-checked like new bookings. Link-name rules live in `core/model.ts` (`handleProblem`, reserved words).

Shared types: `core/model.ts` (Profile, EventType, Availability, PublicHost, AvasaraError).

## How it works

| Table | Holds | Guest (anon) | Host (authenticated) | Server functions (service_role) |
|---|---|---|---|---|
| `profiles` | Name, link name, headline, place, time zone, role | Only via the `public_profiles` view (safe columns, finished profiles) | Own row; can't change `role` | Read |
| `event_types` | Meeting settings, active flag | Active ones | Own: read/write (cap 50) | Read |
| `availability_weekly` / `availability_overrides` | Hours and days off | No | Own: read/write via functions (caps 50/400) | Read |
| `bookings` | Guest details, UTC times, status, hash of the guest's link token | No | Own: read (no token hash), cancel only | Insert, move, cancel (no delete) |
| `events` | Privacy-first analytics | No | No | Insert only |
| `meeting_details` | Own meeting link and invite words (0009). Separate because `event_types` is public | No | Own: read/write | Read |
| `booking_notes` | The host's private note per booking (0011). Separate, so no guest function can pass it on | No | Own: read | Read and write (`host-actions`) |
| `api_keys` | API keys: name, access, first letters, hash (0010) | No | Own: see (not the hash), remove; make through `create_api_key()` | Only through `use_api_key()` |
| `rate_limits` | Attempt counters with hashed keys (0008) | No | No | Only through `take_limits()` |

RLS is on for every table; policies use `(select auth.uid())`. Exact rights per role: migrations 0002, 0004, 0005, tested under both old and new Supabase default grants (`schema.test.ts`). Planned: an encrypted `google_tokens` table (service role only) with the Calendar connector.

## What can go wrong

| Risk | Example | Guard |
|---|---|---|
| Missing RLS or broad grants | New table readable with the public key | Default privileges revoked (0004); every migration grants explicitly; schema tests |
| Writes through a view | Owner-rights view editable by guests | `public_profiles` is select-only (tested) |
| Guest data leak | Booking page sees other guests | Guests only get free start times from `slots` |
| Secret key in the browser | A `VITE_` variable holds `sb_secret_` | Build fails; `data/config.ts` refuses it at startup |
| Free-tier pause | No activity for a week | 6-hourly health check (`.github/workflows/health.yml`) |
| Abuse by a signed-in user | Loop inserts to fill the database | Per-host row caps (0004) |
| Handle squatting / route clashes | `/u/admin` | Reserved list in `core/model.ts` = SQL check (tested to match) |

## How to test

- `pnpm test`: schema tests run every migration in real Postgres (PGlite) as guest, host and server.
- Live, with only the public key: private tables answer 401; `public_profiles` and active `event_types` answer 200 (see the playbook's attack checklist).
- Manual: open a booking page signed out; the network tab shows only free start times.
