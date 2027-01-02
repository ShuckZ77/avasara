# Booking engine

Pure TypeScript with zero dependencies, in `supabase/functions/_shared/core/`. The same files run in Supabase Edge Functions (Deno) now and in Node (Docker) in P8, so keep them free of Deno or Node APIs.

## Files
- `core/types.ts` inputs and outputs · `core/tz.ts` all time zone math (Intl only) · `core/slots.ts` `buildSlots(input)`
- `core/calendar.ts` `CalendarProvider` interface (freeBusy, createEvent, cancelEvent). Google implements it now, Microsoft later · `core/fake-calendar.ts` in-memory provider for tests and sample data
- `core/booking.ts` `checkBookable(input, start)`: the server-side re-check; returns the end time, or AVA-3001 (taken) / AVA-3005 (rules say no, or tampered time)
- Tests: `core/*.test.ts` (run by `pnpm test`)

## How it works

1. **Inputs**: event type (duration, buffers before/after, minimum notice, booking window in days, daily cap), the host's weekly hours in the host's time zone, date overrides, existing Avasara bookings, and Google busy blocks from `freeBusy`.
2. **Candidate slots** (`slots.ts`): for each day in the window, turn the host's working hours into UTC ranges (`tz.ts`, using `Intl.DateTimeFormat`), then step through them by the slot interval. Without a stored interval, step = duration + the longer of the two breaks, so start times leave room for the break (60 + 15 minutes: 9:00, 10:15, 11:30). Several ranges in a day work: those that touch or overlap become one, each of the others starts its own row of times, and a meeting never crosses a gap. Hosts set up to two ranges a day in setup and in Hours (`components/host/HoursEditor.tsx`); more than two saved ranges are shown and kept.
3. **Filter** each candidate, recording *why* it was removed (the debug panel shows these reasons):
   - `outside_hours`: not fully inside working hours
   - `min_notice`: starts too soon
   - `buffer`: too close to another meeting. Each booking keeps the breaks of its own meeting type (also a paused one), so the gap is the longer of "my break" and "their break", never the sum. Google busy blocks have no break of their own
   - `google_busy`: overlaps a Google busy block
   - `booked`: overlaps an Avasara booking
   - `daily_cap`: the host already has the most bookings of THIS meeting type that day (other types don't count); the same for a new booking and a move
4. **Output**: free slots in UTC. The browser shows them in the guest's time zone.
5. **Booking** (`book` function): re-check the slot (fresh `freeBusy` call + rules), insert the booking row, then create the Google event. The database rejects overlaps on its own (see Guard). Right after saving, and after a move, it looks once more at the other bookings: two guests checked at the same moment can otherwise both pass "most per day" or a break. The later one is set to `failed` (a move goes back) and gets AVA-3001.

## Speed of the booking page
- **One call** for the first view: `slots` with `{ action: 'page' }` returns the profile, active meetings and free times for 8 days (first 5 meeting types). `SupabaseStore` shows those times for up to a minute; a booking try drops them.
- **Sent early:** on clean-link cloud builds, `index.html` sends that call itself and starts loading the page's code (`earlyPage` in `vite.config.ts`).
- **Next to the database:** functions run in `VITE_SUPABASE_REGION` (Tokyo) through `?forceFunctionRegion=`; by default they ran in Mumbai, far from the database. Retries let Supabase choose. Change it together with the project's region.
- **No CORS preflight:** guest calls are `text/plain` with no extra headers. Adding any header brings the extra trip back (a test guards this).
- **Google access tokens** are reused from server memory for 45 minutes (`token-cache.ts`), never stored.

## What can go wrong

| Risk | Example |
|---|---|
| Double booking (race) | Two guests click the same 10:00 slot within a second |
| Stale availability | Host adds a meeting in Google after the guest loaded the page |
| Time zone and DST bugs | New York changes clocks; a 9:00 slot shows at 8:00 or vanishes |
| Guest tampering | Guest edits the request to book 03:00, outside hours, or a 5-minute slot |
| Half-done booking | Row saved, but Google event creation fails or times out |
| Slot spam | A bot books every slot with fake emails |
| Day boundaries | Host in Kolkata, guest in Los Angeles: "tomorrow" means different dates |

## Guard

- **Postgres exclusion constraint** on `bookings`: `EXCLUDE USING gist (host_id WITH =, tstzrange(start_utc, end_utc) WITH &&) WHERE (status IN ('confirmed','pending'))` with `btree_gist`. The second insert fails with AVA-3001, and the guest sees "That time was just taken, pick another."
- **Server-side re-check** in `book`: never trust the slot the browser sends; rebuild it from the rules and a fresh `freeBusy`.
- **Moving a booking**: its own time is cut out of any Google busy block that contains it, because Google can join back-to-back meetings into one block.
- **A meeting that has started**: the guest can't move or cancel it any more (AVA-3010), on the private link and in "I'm attending". The host and their API still can, to put a past booking right.
- **The host's time limit** (`core/changes.ts`, from 0016): after it, the guest gets AVA-3011. They always have 15 minutes after booking to fix a mistake. They can still say "I can't come" (`cantCome: true`): that cancels, frees the time, tells the host and sets `late_cancel`. The rule is stored with the booking, so changing the meeting type never changes old bookings. A guest's own move counts from the new start; when the host moves a booking, the guest may answer until the new start. The host and their API have no limit. Every move clears `attended`.
  - **"Still coming?"** (`coming-api.ts`): "I can't come" there takes the same path as on the private page (`changeBooking` with `cantCome`), until the start. "Yes" writes `coming_start`, the start it was said for, so after a move an old yes no longer counts (`saidYes` in `core/rows.ts`); a move also clears it, so moving back does not bring it back. Each answer names the start the guest was looking at: if the host has moved the meeting meanwhile, nothing is saved and the page shows the new time.
  - **Two at once:** a cancel is saved only if the booking still has the status and start that were read (`updateBooking` with `still`). Google can take seconds to answer in between, so a second tap, or the host, may be faster: the loser changes nothing and tells nobody.
  - **Where people read it** (`lib/change-limit.ts`): the meeting editor ("Booking rules"), the form before Confirm, the confirmation, the private page, the new time before a move, and the invite ("up to 24 hours before": hours, never a date, because moving an event does not rewrite its text).
  - **The server decides** if it is too late: `late: true` in the guest's view, never the phone's clock. A page left open past the limit gets AVA-3011, shows the booking again and then offers "I can't come".
- **The host's questions** (`core/questions.ts`, from 0016): one file for the editor, the form and the server. `book` checks the answers after the meeting type and before the free time; if they don't fit: AVA-3012. A changed question gets a new id (`questionsToSave`), so an answer can never land under other words. The API asks none. In the form (`BookingPage.tsx`), AVA-3012 loads the meeting again, keeps every answer whose question still exists and stays on the form. The editor (`QuestionBuilder.tsx`) previews with the real form (`GuestFields.tsx`), so the two can't drift apart.
- **Guests sign in with Google** (`event_types.guest_google`, from 0016, off by default): see [auth-and-tokens.md](auth-and-tokens.md). `book` checks it after the meeting type and the pause, before the questions and the free time; the limit per guest email then counts Google's email. "Book next" goes to `host-actions` (`hostBook`) instead of `book`, for every meeting: the host's session says who books, so no sign-in and no bot check is asked, the host gets no alert about their own booking, and everything else is the same.
- **Store UTC only** (`timestamptz`); convert at the edges. Time zone math only in `tz.ts`.
- **Empty week**: "Find the next free time" (`NoTimes.tsx`) asks week by week, only after a tap, and stops at the booking window or after 12 weeks. Then it tries the weeks before the one on screen. Each week is one call on Google's busy times, so never make it automatic.
- **Half-done booking**: the booking is saved as `confirmed` first, then the Google event is made. If Google fails, the booking stands and the event is tried again in the background (docs/modules/google.md, "When Google fails").
- **Spam** (`_shared/guard.ts`; numbers and the words people read in `core/limits.ts`; hosts see them in the "Room to grow" card under Insights):

  | Counted per | Limit | Why this size |
  |---|---|---|
  | Visitor address, free times | 300 / 10 min | Each view asks Google for busy times |
  | Visitor address, name for a link preview | 3,000 / 10 min | Asked by our own Cloudflare function, so many guests share one address |
  | Visitor address, bookings | 30 / hour, 100 / day | Indian mobile networks put many people behind one address |
  | Guest email (all hosts together) | 8 / hour, 15 / day | Stops using invites to flood someone's inbox |
  | Host | 60 / hour, 200 / day | Caps the damage of a many-address attack |
  | One booking, moves | 6 / day | Each move emails people; cancelling is never limited |
  | Visitor address, private link | 120 / 10 min | |
  | Visitor address, counted visits | 120 / 10 min, 300 / day | Keeps one sender from filling the events table |

  - Address = `cf-connecting-ip` only. `x-forwarded-for` can be faked; Cloudflare refuses a faked `cf-connecting-ip` (tested live, 403).
  - Counters: table `rate_limits`, reached only through `take_limits()`; keys are keyed hashes (no addresses or emails).
  - **Bot check:** Cloudflare Turnstile on the details step (`apps/web/src/lib/turnstile.ts`), verified by `book`. Never in the demo. On when both keys are set: `VITE_TURNSTILE_SITE_KEY` (GitHub variable, public) and `TURNSTILE_SECRET_KEY` (Supabase secret). Set the variable and deploy BEFORE the secret, or guests are refused.
  - Our own trouble (table missing, Cloudflare down, wrong secret) lets the booking through and logs `unavailable`.
  - Check: `/functions/v1/health` shows `limits` and `botCheck` as on/off.
  - Later, if needed: "confirm by email" for new guests.

## How to test

- Unit (`core/*.test.ts`, Vitest): each filter reason; Kolkata host + New York guest across the March and November DST changes; buffers at the edge of hours; daily cap; minimum notice exactly at the limit.
- Database: a SQL test that inserts two overlapping bookings and expects the second to fail.
- Manual: open the page in two browsers, book the same slot in both, confirm one wins and the other sees the friendly error.
