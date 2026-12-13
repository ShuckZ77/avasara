# Day 5: guest booking page + book function

**Goal:** a guest opens your link, picks a time, and gets a Google invite with a Meet link.

**Read:** `docs/modules/booking-engine.md`, `docs/modules/google.md`, `docs/design.md` (guest flow).

**Files:**
- `src/pages/BookingPage.tsx` (`/u/:handle/:slug?`): host card, event types, month calendar, slots in the guest's time zone (with a zone picker), form (name, email, notes), confirmation screen.
- `supabase/functions/book/index.ts`: validate input; rebuild the slot from rules + fresh freeBusy; insert `pending`; create the Google event (`conferenceDataVersion=1`, `sendUpdates=all`, `requestId` = booking id); set `confirmed` + `google_event_id`; on Google failure set `failed` and return AVA-3002. Overlap insert error → AVA-3001.
- Cancel link: `cancel_token` in the confirmation; `supabase/functions/cancel/index.ts` deletes the Google event and sets `cancelled`.

**Rules:** never trust times from the browser; booking page never reads the `bookings` table.

**Tests:** book handler unit tests with `google.fake.ts`: success, slot taken, Google failure.

**Done when:** a real booking from a second Google account shows on both calendars with a Meet link; cancelling removes it.

**You check:** book from two browsers at the same slot; one gets "That time was just taken."
