-- Avasara schema v1.13: Phase 0.3, the "Avasara calendar" for every host, and host-chosen reminders (owner's decisions,
-- 30 Dec 2026; PM workspace plans/next-up-2026-12-22.md). Booking emails from the host's Gmail are removed: they needed
-- gmail.send, a sensitive permission, and the app now uses non-sensitive permissions only.
-- Run AFTER the matching code is live (it is safe before too: hosts who haven't reconnected keep booking on their main
-- calendar until they do).

-- 1. Everyone, new and existing, books into the Avasara calendar. Existing hosts see "Reconnect once" on My Home.
alter table public.profiles alter column calendar_mode set default 'avasara';
update public.profiles set calendar_mode = 'avasara' where calendar_mode = 'primary';

-- 2. The host's own reminders on each new booking, in minutes before it starts; null = off.
--    Defaults: an email an hour before; no extra pop-up (the copy on the main calendar brings the host's usual one).
alter table public.profiles add column remind_email_min integer default 60 check (remind_email_min in (15, 30, 60, 120, 1440));
alter table public.profiles add column remind_popup_min integer check (remind_popup_min in (5, 10, 15, 30, 60));
-- The host may change only these two of the new columns (the update grant names columns; calendar_mode stays the server's).
grant update (remind_email_min, remind_popup_min) on public.profiles to authenticated;

-- 3. Booking emails are gone: their table (encrypted Gmail keys) and the status function.
--    A host who had them on can also remove Avasara under Google Account > Security > Third-party connections.
drop function if exists public.my_mail_status();
drop table if exists public.google_mail;
