# Database changes: what "run this SQL" means

**The short version.** Our code goes live by itself after every push. The database does not: its tables only change when someone runs a small script. Each script is a numbered file in `supabase/migrations/`, and you run each one **once, in order**.

Think of it as a shop. The code is the staff, who get new instructions every day. The database is the building. A new shelf has to be built before staff can put anything on it.

## What happens when you press Run
1. Supabase reads the file from top to bottom.
2. `create table` adds an empty table. `create function` teaches the database a small job. `grant` and `revoke` decide who may use them. `policy` limits each host to their own rows.
3. Your existing hosts and bookings stay as they are, unless the file's first lines say otherwise.
4. If a line fails, read the red message and stop. Send the message; don't press Run again and again.

Running a file twice gives an error such as "already exists". That is harmless: it means the work was already done.

## How we keep it safe
- Every file is tested on a real Postgres before you see it (`supabase/migrations/schema.test.ts`): as a guest, as a host, as another host, and as the server.
- The code is written to keep bookings working while a file is still waiting.
- A file that has been run is never edited. A change gets a new number.

## What each file did

| File | In plain words | Run |
| --- | --- | --- |
| `0001_init` | The first tables: hosts, meeting types, hours, days off, bookings, events. No two bookings can overlap | 14 Dec 2026 |
| `0002_explicit_grants` | Exactly who may read or write what | 14 Dec 2026 |
| `0003_host_actions` | Save setup, hours or days off in one go: all of it or none | 14 Dec 2026 |
| `0004_limits_and_hardening` | Most rows per host (50 meeting types...) and tighter rights | 14 Dec 2026 |
| `0005_server_grants` | What our server may do | 14-15 Dec 2026 |
| `0006_google_calendar` | A locked table for encrypted Google access | 14-15 Dec 2026 |
| `0007_google_sheet` | Remembers which Google Sheet is yours | 14-15 Dec 2026 |
| `0008_rate_limits` | Counters that stop spam bookings. No email or address is stored, only a scrambled code | 15 Dec 2026 |
| `0009_meeting_details_and_insights` | A private table for your own meeting links and invite messages; saves anonymous visits; counts them for Insights | 15 Dec 2026 |
| `0010_api_keys` | A table for API keys. It stores only a fingerprint of each key, so even we can't read them. Also teaches the database to make a key and to recognise one | 15 Dec 2026 |
| `0011_booking_notes` | A private table for your own notes on bookings. Guests can't see it, and a note disappears with its booking | 15 Dec 2026 |
| `0012_booking_emails` | A locked table for a second, separate Google key that can only send email, so Avasara can email you about bookings from your own Gmail. Also lets you see whether those emails are on | 21 Dec 2026 |
| `0013_avasara_calendar` | Lets bookings go into an "Avasara" calendar in the host's own Google account instead of the main one (so Google needs no review). Adds a per-host switch that only the owner can turn on while testing, the calendar's ID (kept on the profile so a reconnect finds the same calendar), and which calendar each booking's event is in | 30 Dec 2026 |
| `0014_avasara_calendar_for_all` | Everyone's bookings go into their own "Avasara" calendar (new hosts start that way; existing hosts are asked to reconnect once). Adds your reminder choices (an email and a pop-up before each meeting, which you set on My Home). Removes the booking-emails table and its Gmail keys | **Not run yet** |
