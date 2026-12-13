# Booking engine

Pure TypeScript with zero dependencies, in `supabase/functions/_shared/core/`. The same files run in Supabase Edge Functions (Deno) now and in Node (Docker) in P8, so keep them free of Deno or Node APIs.

## Files
- `core/types.ts` inputs and outputs · `core/tz.ts` all time zone math (Intl only) · `core/slots.ts` `buildSlots(input)`
- `core/calendar.ts` `CalendarProvider` interface (freeBusy, createEvent, cancelEvent). Google implements it now, Microsoft later · `core/fake-calendar.ts` in-memory provider for tests and sample data
- `core/booking.ts` `checkBookable(input, start)`: the server-side re-check; returns the end time, or AVA-3001 (taken) / AVA-3005 (rules say no, or tampered time)
- Tests: `core/*.test.ts` (run by `pnpm test`)

## How it works

1. **Inputs**: event type (duration, buffers before/after, minimum notice, booking window in days, daily cap), the host's weekly hours in the host's time zone, date overrides, existing Avasara bookings, and Google busy blocks from `freeBusy`.
2. **Candidate slots** (`slots.ts`): for each day in the window, turn the host's working hours into UTC ranges (`tz.ts`, using `Intl.DateTimeFormat`), then step through them by the slot interval (default = duration).
3. **Filter** each candidate, recording *why* it was removed (the debug panel shows these reasons):
   - `outside_hours`: not fully inside working hours
   - `min_notice`: starts too soon
   - `buffer`: the slot plus its buffers touches another booking
   - `google_busy`: overlaps a Google busy block
   - `booked`: overlaps an Avasara booking
   - `daily_cap`: host already has the max bookings that day
4. **Output**: free slots in UTC. The browser shows them in the guest's time zone.
5. **Booking** (`book` function): re-check the slot (fresh `freeBusy` call + rules), insert the booking row, then create the Google event. The database rejects overlaps on its own (see Guard).

## What can go wrong

| Risk | Example |
|---|---|
| Double booking (race) | Two guests click the same 10:00 slot within a second |
| Stale availability | Host adds a meeting in Google after the guest loaded the page |
| Time zone and DST bugs | New York changes clocks; a 9:00 slot shows at 8:00 or vanishes |
| Guest tampering | Guest edits the request to book 03:00, outside hours, or a 5-minute slot |
| Half-done booking | Row saved, but Google event creation fails |
| Slot spam | A bot books every slot with fake emails |
| Day boundaries | Host in Kolkata, guest in Los Angeles: "tomorrow" means different dates |

## Guard

- **Postgres exclusion constraint** on `bookings`: `EXCLUDE USING gist (host_id WITH =, tstzrange(start_utc, end_utc) WITH &&) WHERE (status IN ('confirmed','pending'))` with `btree_gist`. The second insert fails with AVA-3001, and the guest sees "That time was just taken, pick another."
- **Server-side re-check** in `book`: never trust the slot the browser sends; rebuild it from the rules and a fresh `freeBusy`.
- **Store UTC only** (`timestamptz`); convert at the edges. Time zone math only in `tz.ts`.
- **Half-done booking**: insert as `pending`, create the Google event, then set `confirmed` with the event id. If Google fails, set `failed`, log AVA-3002, and tell the guest. A cleanup query lists `pending` rows older than 10 minutes.
- **Spam** (P1): rate limit per IP and per email, Cloudflare Turnstile on the booking form, optional "confirm by email" for new guests.

## How to test

- Unit (`core/*.test.ts`, Vitest): each filter reason; Kolkata host + New York guest across the March and November DST changes; buffers at the edge of hours; daily cap; minimum notice exactly at the limit.
- Database: a SQL test that inserts two overlapping bookings and expects the second to fail.
- Manual: open the page in two browsers, book the same slot in both, confirm one wins and the other sees the friendly error.
