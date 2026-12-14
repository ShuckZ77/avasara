-- Avasara schema v1.6: the host's "Avasara bookings" Google Sheet (a mirror; the database stays the source of truth).
-- One Google connection per host covers whichever features they turned on (calendar and/or sheet), told apart by the
-- granted scopes. The sheet lives in the host's own Drive, created by Avasara under drive.file (only files it made).
-- Docs: https://developers.google.com/drive/api/guides/api-specific-auth (drive.file)

alter table public.google_tokens add column sheet_id text check (sheet_id ~ '^[A-Za-z0-9_-]{20,100}$');

-- Replaces my_calendar_status(): what a host may know about their Google connection (never the token).
create function public.my_google_status()
returns table (connected boolean, status text, google_email text, calendar boolean, sheet_id text)
language sql stable security definer set search_path = '' as $$
  select true, t.status, t.google_email,
         t.scopes like '%calendar.events.owned%' and t.scopes like '%calendar.freebusy%',
         t.sheet_id
  from public.google_tokens t where t.host_id = auth.uid()
  union all
  select false, null, null, false, null where not exists (select 1 from public.google_tokens t where t.host_id = auth.uid())
$$;
revoke execute on function public.my_google_status() from public, anon;
grant execute on function public.my_google_status() to authenticated;
