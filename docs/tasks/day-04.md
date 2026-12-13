# Day 4: slot engine + tests + slots function

**Goal:** the server returns correct free slots for any host and day, with reasons for hidden ones.

**Read:** `docs/modules/booking-engine.md`, `docs/modules/google.md`, `docs/testing.md`.

**Files:**
- `supabase/functions/_shared/core/tz.ts`: local time ↔ UTC using `Intl` only.
- `supabase/functions/_shared/core/slots.ts`: `buildSlots(input) → { free: Slot[], hidden: { start, reason }[] }`.
- `supabase/functions/_shared/core/*.test.ts`: cases listed in `docs/testing.md` (incl. Kolkata host + New York guest across DST).
- `supabase/functions/_shared/google.ts` (`freeBusy`, token refresh) and `google.fake.ts` (used when `GOOGLE_FAKE=1`).
- `supabase/functions/slots/index.ts`: public; input `{ handle, eventSlug, from, to }`; returns free slots in UTC; returns `hidden` only for the signed-in owner with `debug=1`.

**Rules:** core files import nothing outside `core/` and use explicit `.ts` imports. Cache freeBusy per host for 60 seconds.

**Tests:** every reason (`outside_hours`, `min_notice`, `buffer`, `google_busy`, `booked`, `daily_cap`) has a test.

**Done when:** `pnpm test` green; calling the deployed `slots` function for your handle returns slots that match your real calendar.

**You check:** add a meeting in Google Calendar tomorrow 11:00, call slots, the 11:00 slot is gone.
