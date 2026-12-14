-- Avasara schema v1.5: Google Calendar connection.
-- Hosts' Google refresh tokens are stored ENCRYPTED (AES-GCM, key in the function secrets, never in the database)
-- in a table nobody can reach through the API: only the server functions (service_role) read and write it.
-- Hosts see just "connected or not" through my_calendar_status().
-- Docs: https://developers.google.com/calendar/api/auth

create table public.google_tokens (
  host_id        uuid primary key references public.profiles (id) on delete cascade,
  enc_refresh    text not null check (char_length(enc_refresh) <= 2000),   -- base64(iv || ciphertext)
  scopes         text not null check (char_length(scopes) <= 1000),
  google_email   text check (char_length(google_email) <= 254),
  status         text not null default 'ok' check (status in ('ok', 'broken')), -- broken = revoked/expired: ask to reconnect
  connected_at   timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
alter table public.google_tokens enable row level security;
-- No policies and no grants for anon/authenticated: invisible through the API.
revoke all on public.google_tokens from anon, authenticated;
grant select, insert, update, delete on public.google_tokens to service_role;

-- The Meet link of a booking (shown to the guest and in the host's list). Set by the server after Google creates the event.
alter table public.bookings add column meet_url text check (meet_url ~ '^https://meet\.google\.com/');
grant update (google_event_id, meet_url) on public.bookings to service_role;
grant select (meet_url) on public.bookings to authenticated;

-- What a host may know about their own connection: connected or not, healthy or not, which Google account.
create function public.my_calendar_status() returns table (connected boolean, status text, google_email text, connected_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select true, t.status, t.google_email, t.connected_at from public.google_tokens t where t.host_id = auth.uid()
  union all
  select false, null, null, null where not exists (select 1 from public.google_tokens t where t.host_id = auth.uid())
$$;
revoke execute on function public.my_calendar_status() from public, anon;
grant execute on function public.my_calendar_status() to authenticated;

-- A host disconnects: removes their own token (the function revokes it at Google first).
create function public.disconnect_my_calendar() returns void
language sql security definer set search_path = '' as $$
  delete from public.google_tokens where host_id = auth.uid()
$$;
revoke execute on function public.disconnect_my_calendar() from public, anon;
grant execute on function public.disconnect_my_calendar() to authenticated;
