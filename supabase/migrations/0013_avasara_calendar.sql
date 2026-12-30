-- Avasara schema v1.12: the "Avasara calendar" (owner's decision, 30 Dec 2026; PM workspace plans/avasara-strategy-2026-12-30.html).
-- Bookings can go into a calendar that Avasara creates in the host's own Google account (permission calendar.app.created,
-- which Google rates non-sensitive, so the app needs no Google review), instead of the host's main calendar.
-- A per-host switch while we test; nothing changes for anyone until it is turned on.
-- Docs: https://developers.google.com/workspace/calendar/api/auth

-- Which way a host's bookings are written. 'primary' = as before (main calendar). 'avasara' = the Avasara calendar.
-- Hosts can't change it themselves yet: their update permission on profiles names its columns, and this one isn't among them.
alter table public.profiles add column calendar_mode text not null default 'primary' check (calendar_mode in ('primary', 'avasara'));

-- The Avasara calendar's ID in the host's Google account (set when it is created; recreated if the host deletes it).
-- On the profile, not the Google connection, so a disconnect and reconnect finds the same calendar instead of making a second.
alter table public.profiles add column avasara_calendar_id text check (avasara_calendar_id ~ '^[A-Za-z0-9._@-]{5,200}$');
grant update (avasara_calendar_id) on public.profiles to service_role;

-- Which calendar each booking's event lives in. Null = the host's main calendar, as every booking until now.
alter table public.bookings add column google_calendar_id text check (google_calendar_id ~ '^[A-Za-z0-9._@-]{5,200}$');
grant update (google_calendar_id) on public.bookings to service_role;

-- What a host may know about their Google connection (never the token). Changes: "calendar" is on only with the permission
-- the host's mode needs (main calendar: events.owned; Avasara calendar: app.created), so Home asks to reconnect when the
-- mode changes; and the mode is shown, so the app asks Google for the right permission.
drop function public.my_google_status();
create function public.my_google_status()
returns table (connected boolean, status text, google_email text, calendar boolean, sheet_id text, calendar_mode text)
language sql stable security definer set search_path = '' as $$
  select true, t.status, t.google_email,
         t.scopes like '%calendar.freebusy%' and t.scopes like (case p.calendar_mode when 'avasara' then '%calendar.app.created%' else '%calendar.events.owned%' end),
         t.sheet_id,
         p.calendar_mode
  from public.google_tokens t join public.profiles p on p.id = t.host_id where t.host_id = auth.uid()
  union all
  select false, null, null, false, null, (select p.calendar_mode from public.profiles p where p.id = auth.uid())
  where not exists (select 1 from public.google_tokens t where t.host_id = auth.uid())
$$;
revoke execute on function public.my_google_status() from public, anon;
grant execute on function public.my_google_status() to authenticated;
