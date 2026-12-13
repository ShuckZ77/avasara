# Architecture

## Showcase (MVP to P7)
```
Guest phone / Host browser
        |
React app on GitHub Pages  (static; holds only Supabase URL + anon key)
        |
Supabase
  - Auth: Google sign-in (sessions)
  - Postgres + RLS: profiles, event_types, availability, bookings, google_tokens (private)
  - Edge functions (Deno): save-google-token, slots, book   <- only these hold the Google token
        |
Google Calendar API (free/busy, create event + Meet, invite guest)
```

## Five layers
1. Screens (`apps/web/src/pages`)
2. Dawn design system (`apps/web/src/components/ui`, tokens in `tailwind.config.ts`)
3. Core logic (`supabase/functions/_shared/core`) — shared by web, functions, tests, later Docker
4. API runtime (Supabase edge functions now; Node in Docker P8; Cloudflare Workers P10)
5. Data and integrations (Postgres/SQLite, Google, AI providers)

Only layers 4 and 5 change between hosting modes.

## Request flows
- **Sign-in:** web → `supabase.auth.signInWithOAuth` (Google, scopes, offline) → Google consent → Supabase session → web calls `save-google-token` with the provider refresh token → encrypted into `google_tokens`.
- **Show slots:** guest page → `slots?host=&event=&from=&to=&tz=` → loads availability + event rules → refreshes Google access token → `freeBusy` → core `computeSlots()` → list of UTC starts (+ reasons in debug mode).
- **Book:** guest submits → `book` → validate form → re-run `computeSlots` for that one slot → insert booking (overlap constraint blocks doubles) → Calendar `events.insert` with Meet + guest attendee + `sendUpdates=all` → return confirmation. If Google fails after insert, mark booking `failed` and return AVA-3002.

## Key tables (summary; full SQL in migrations)
- `profiles(id = auth.uid, username unique, name, time_zone, bio, accent)`
- `event_types(id, host_id, slug, title, minutes, location, buffer_before, buffer_after, min_notice_min, max_per_day, form jsonb, active)`
- `availability(host_id, weekday, start_minute, end_minute)` + `date_overrides`
- `bookings(id, host_id, event_type_id, start_utc, end_utc, guest_name, guest_email, guest_phone, answers jsonb, status, source, google_event_id, manage_token_hash)` with an exclusion constraint so no two active bookings of one host overlap: `EXCLUDE USING gist (host_id WITH =, tstzrange(start_utc, end_utc) WITH &&) WHERE (status IN ('confirmed','pending'))` (needs the `btree_gist` extension, available on Supabase)
- `google_tokens(host_id, refresh_token_enc, scopes, status)` — no RLS select policy for anyone; service role only.
