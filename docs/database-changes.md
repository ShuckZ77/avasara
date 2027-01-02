# Database changes: what "run this SQL" means

**The short version.** Our code goes live by itself after every push. The database does not: its tables only change when someone runs a small script. Each script is a numbered file in `supabase/migrations/`, and you run each one **once, in order**.

Think of it as a shop. The code is the staff, who get new instructions every day. The database is the building. A new shelf has to be built before staff can put anything on it.

## What happens when you press Run
1. Supabase reads the file from top to bottom.
2. `create table` adds an empty table. `create function` teaches the database a small job. `grant` and `revoke` decide who may use them. `policy` limits each host to their own rows.
3. Your existing hosts and bookings stay as they are, unless the file's first lines say otherwise.
4. If a line fails, read the red message and stop. Send the message; don't press Run again and again.

Running a file twice gives an error such as "already exists". That is harmless: it means the work was already done. From 0015 on, running a file again gives no error and changes nothing.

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
| `0014_avasara_calendar_for_all` | Everyone's bookings go into their own "Avasara" calendar (new hosts start that way; existing hosts are asked to reconnect once). Adds your reminder choices (an email and a pop-up before each meeting, which you set on My Home). Removes the booking-emails table and its Gmail keys | 30 Dec 2026 |
| `0015_safety_address_alerts` | Old link names stay yours for 12 months, nobody can download the list of hosts, a daily cap on counted visits, the address of in-person meetings, and a table for alert devices. Explained below | 2 Jan 2027 |
| `0016_questions_changes_marks` | Your own questions to guests, until when a guest may move or cancel, and who came. Explained below | 2 Jan 2027 |
| `0017_busy_calendars` | More than one calendar can block a host's time. Explained below | Not yet: first the check in Google Cloud |

## 0015, step by step (run on 2 Jan 2027)

**When:** after the code of this phase is live, not before. The app works without it; only the new parts stay hidden.

**How:** Supabase dashboard, SQL Editor, New query. Paste all of `supabase/migrations/0015_safety_address_alerts.sql`, press Run. It should say "Success. No rows returned". Takes a few seconds.

**What it does, step by step:**
1. **A version number.** The app can ask "which file was run last?" and shows a new setting only when the database can save it.
2. **Old link names.** When a host changes their link, the old name stays theirs for 12 months, and they can take it back. So an old QR code never leads to a stranger. Each host keeps the last 5 names. If an account is deleted, its name is blocked for 12 months too.
3. **No public list of hosts.** Until now, anyone with our public key could download every host's name and link, and every active meeting. That door is removed. Booking pages are not affected: they get one host at a time from our server.
4. **Counted visits.** At most 20,000 a day, and none while that table is over 200 MB, so they can't fill the free database. Only counting stops then; booking goes on.
5. **"I'm attending".** The person's email is no longer part of a web address inside our system, so it can't end up in a log.
6. **The address of an in-person meeting.** A new column in the private table that already holds your own meeting link. Only people who booked see it.
7. **Alert devices.** An empty table for the phones and computers that will get booking alerts. It stays empty until a host turns alerts on.

**What it doesn't touch:** no booking, host or meeting is changed or deleted.

**After it ran:** reload any Avasara tab that was open since before the release. Then open Meetings, edit an in-person meeting: "Where do you meet?" is there.

**If something is off:**

| What happened | Result | What to do |
| --- | --- | --- |
| Run before the code is live | The link-name check in Setup and Profile fails. Booking is fine | Release the code; it then works by itself |
| An old tab is still open | The same check fails in that tab | Reload the tab |
| Run twice | Nothing changes | Nothing |
| A red message | Nothing was changed: the file is all or nothing | Send the message |

## 0016, step by step (run on 2 Jan 2027)

**When:** after 0015, and after the code of the questions, the time limit and "Came / Didn't come" is live. The app works without it; only these new parts stay hidden.

**How:** the same way. SQL Editor, New query, paste all of `supabase/migrations/0016_questions_changes_marks.sql`, press Run. It should say "Success. No rows returned".

**What it does, step by step:**
1. **Checks for 0015.** If 0015 was not run yet, it stops with "Run 0015 first, then this file again." and changes nothing.
2. **Three new boxes on each meeting type:** until when a guest may change a booking (it starts at 24 hours before), your questions (at most 5), and a switch for guest sign-in with Google. The switch is off until a host turns it on.
3. **New boxes on each booking:** the time limit as it was when the guest booked, the guest's answers, "can't come" said after the limit, "yes, I'm coming", and came or didn't come. Only you and our server can read the answers, like notes.
4. **A small job, "mark who came".** It works only for your own booking, and only once the meeting has started.
5. **The version number** becomes 16, so the app shows the new settings.

**What changes for you:** from then on, guests can move or cancel a NEW booking only until 24 hours before, unless you pick another limit in Meetings. After the limit they can still tell you they can't come. Bookings already made keep the old rule: until the meeting starts.

**What it doesn't touch:** no booking, host or meeting is changed or deleted.

**If something is off:**

| What happened | Result | What to do |
| --- | --- | --- |
| "Run 0015 first, then this file again." | Nothing was changed | Run 0015, then this file again |
| Run before the code is live | Nothing breaks. New bookings keep the old rule | Nothing |
| Run twice, or 0015 again after it | Nothing changes | Nothing |
| A red message | Nothing was changed | Send the message |

## 0017, step by step (not run yet)

**First, one check in Google Cloud.** Showing a host the names of their calendars needs one more permission. Google Cloud, Google Auth Platform, Data Access, "Add or remove scopes": find `.../auth/calendar.calendarlist.readonly`, tick it, press Update and look which list it lands in.
- "Your non-sensitive scopes": press Save, then run the file below.
- "Your sensitive scopes": don't save and don't run the file. Hosts would see Google's warning screen. Nothing else is affected.

**When:** after the code is live and the check is fine. Running the file is what makes the setting appear on My Home.

**How:** the same way. SQL Editor, New query, paste all of `supabase/migrations/0017_busy_calendars.sql`, press Run. It should say "Success. No rows returned".

**What it does, step by step:**
1. **A new box beside each Google connection:** the IDs of up to 10 more calendars to check. Empty for everyone at first. Only our server can read it.
2. **A small rule:** when a host connects another Google account, the old choice is forgotten.
3. **My Home may ask how many are chosen.** It gets the number, never the IDs.
4. **The version number** becomes 17.

**What it doesn't touch:** no booking, host, meeting or Google connection is changed or deleted.

**If something is off:** running it before the code is live, or twice, changes nothing. A red message means nothing was changed: send the message.
