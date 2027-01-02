-- Avasara schema v1.16: more than one calendar can block a host's time. Run AFTER 0016, after the matching code is live, and
-- after checking in Google Cloud that calendar.calendarlist.readonly is "non-sensitive" (docs/database-changes.md): running
-- this is what makes the setting appear. Safe to run twice.

-- 1. The calendars checked beside the main one and the Avasara one. Only their ids, never names. With the Google connection,
--    because the ids mean nothing without it: Disconnect deletes both. Only the server can read or write this table.
alter table public.google_tokens add column if not exists busy_calendars text[] not null default '{}'
  check (cardinality(busy_calendars) <= 10 and char_length(array_to_string(busy_calendars, ',', '?')) <= 2600);

-- 2. Another Google account is another list of calendars: forget the old choice.
create or replace function public.forget_busy_calendars() returns trigger language plpgsql set search_path = '' as $$
begin
  if lower(new.google_email) is distinct from lower(old.google_email) then new.busy_calendars := '{}'; end if;
  return new;
end $$;
revoke execute on function public.forget_busy_calendars() from public, anon, authenticated;
drop trigger if exists forget_busy_calendars on public.google_tokens;
create trigger forget_busy_calendars before update on public.google_tokens for each row execute function public.forget_busy_calendars();

-- 3. My Home shows how many are chosen. The rest of the answer is as in 0013.
drop function if exists public.my_google_status();
create function public.my_google_status()
returns table (connected boolean, status text, google_email text, calendar boolean, sheet_id text, calendar_mode text, busy_calendars int)
language sql stable security definer set search_path = '' as $$
  select true, t.status, t.google_email,
         t.scopes like '%calendar.freebusy%' and t.scopes like (case p.calendar_mode when 'avasara' then '%calendar.app.created%' else '%calendar.events.owned%' end),
         t.sheet_id,
         p.calendar_mode,
         cardinality(t.busy_calendars)
  from public.google_tokens t join public.profiles p on p.id = t.host_id where t.host_id = auth.uid()
  union all
  select false, null, null, false, null, (select p.calendar_mode from public.profiles p where p.id = auth.uid()), 0
  where not exists (select 1 from public.google_tokens t where t.host_id = auth.uid())
$$;
revoke execute on function public.my_google_status() from public, anon;
grant execute on function public.my_google_status() to authenticated;

create or replace function public.schema_version() returns int language sql immutable set search_path = '' as 'select 17';
revoke execute on function public.schema_version() from public, anon;
grant execute on function public.schema_version() to authenticated, service_role;

notify pgrst, 'reload schema';
