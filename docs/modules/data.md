# Data, tables and RLS

Supabase Postgres. Migrations in `supabase/migrations/`, applied with `supabase db push`. From P8, Drizzle ORM keeps one schema for Postgres and SQLite.

## Schema
The master definition is `supabase/migrations/0001_init.sql`: tables, checks, the `bookings_no_overlap` exclusion constraint and row-level security. `supabase/migrations/schema.test.ts` runs it in real Postgres (PGlite, developer-only) and checks the double-booking guard, link-name rules and RLS for guests and hosts.

## Stores (adapters)
Every screen talks to one contract, `DataStore` (`apps/web/src/data/store.ts`); screens never import an adapter.

| Adapter | When | Notes |
| --- | --- | --- |
| `LocalStore` (`data/local-store.ts`) | Now (default) | Whole model in this browser: **IndexedDB via Dexie** (`data/backend.ts`, database `avasara`), with a localStorage JSON fallback where IndexedDB is missing. Tables and columns are identical to the SQL (`data/rows.ts`). Bookings are re-checked and written in one transaction (no double booking across tabs). Guest link tokens stored only as SHA-256 hashes. Seeded with the sample host. See it at `#/db`. |
| `SupabaseStore` | Day 2+ (`VITE_DATA_STORE=supabase`) | Real shared links; free slots from the `slots` function, bookings via the `book` function. |
| SQLite (Drizzle) | P8 Docker | One schema for Postgres and SQLite. |

No two-way sync: bookings need one shared source of truth to prevent double booking. When a host first connects Supabase, a one-time "import my local setup" copies their profile, hours and meeting types.

Host side of the contract: `currentHost`, `signIn` (local: a test host in this browser; Supabase: Google), `signOut`, `isHandleAvailable`, `completeSetup` (link name + hours + first meeting in one step), then editing: `saveProfile` (incl. link-name change), `saveEventType` (create/update/pause), `deleteEventType` (pauses instead if bookings exist), `saveHours`, `setDaysOff`; bookings: `listMyBookings` (own only), `cancelBooking` (status -> cancelled; the time is free again). Guest side (no account): `getGuestBooking`, `guestCancel`, `guestReschedule` with the secret token from the manage link `#/b/<id>/<token>`; only its SHA-256 hash is stored; reschedules are re-checked like new bookings. Link-name rules live in `core/model.ts` (`handleProblem`, reserved words).

Shared types: `core/model.ts` (Profile, EventType, Availability, Booking, PublicHost, AvasaraError).

## How it works

| Table | Holds | Who can read |
|---|---|---|
| `profiles` | Host name, handle (`/u/<handle>`), time zone, avatar | Public: name, handle, avatar. Owner: everything |
| `event_types` | Title, slug, duration, buffers, notice, window, daily cap, location type, active | Public if active. Owner: all |
| `availability` | Weekly hours (weekday, start, end) + date overrides | Owner only. Slots function reads with the service role |
| `bookings` | Host, event type, guest name/email/notes, `start_utc`, `end_utc`, status, `google_event_id`, cancel token | Owner only. Guests act through functions with their cancel token |
| `google_tokens` | Encrypted refresh token per host | Nobody through the API. Service role only |
| `logs` (optional, dev) | requestId, function, code, ms | Owner of the row only |

Row Level Security is **on for every table**. Policies use `auth.uid() = host_id` (or `= id` on profiles).

## What can go wrong

| Risk | Example |
|---|---|
| Missing RLS | New table added without RLS; anyone with the anon key reads all bookings |
| Guest data leak | Public booking page query returns other guests' names |
| Service key in browser | `SUPABASE_SERVICE_ROLE_KEY` put in a `VITE_` variable ships to every visitor |
| Free-tier pause | Supabase free projects pause after a week without activity |
| Storage limit | Free tier is 500 MB; logs grow fast |
| Handle squatting | Someone claims `/u/google` |

## Guard

- Every migration that creates a table also runs `alter table ... enable row level security`. A CI check (`scripts/check-rls.sql`) fails if any public table has RLS off.
- The booking page never reads `bookings`; it calls the `slots` function, which returns times only.
- Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are allowed in the browser. Service key only in function secrets.
- A GitHub Actions cron pings the project daily during the showcase so it does not pause.
- Delete dev logs older than 7 days; keep logs free of personal data.
- Reserved handles list in `core/handles.ts`.

## How to test

- SQL: with the anon key, `select * from bookings` returns zero rows.
- CI: `check-rls.sql` passes.
- Manual: open the booking page signed out; the network tab shows only slot times, no guest data.
