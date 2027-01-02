-- Avasara schema v1.14: safer link names, no public host list, a cap on counted visits, the in-person address, and
-- the devices that get booking alerts. Run AFTER the matching code is live. Safe to run twice.
-- Plan: docs/database-changes.md. Push: https://www.rfc-editor.org/rfc/rfc8030

-- 0. How the app knows what has been run. Made only if missing, so running this file again never turns a newer number back.
do $do$ begin
  if to_regprocedure('public.schema_version()') is null then
    execute $f$ create function public.schema_version() returns int language sql immutable set search_path = '' as 'select 15' $f$;
  end if;
end $do$;
revoke execute on function public.schema_version() from public, anon;
grant execute on function public.schema_version() to authenticated, service_role;

-- 1. A link name someone gave up stays theirs for 12 months, so old QR codes and messages can't lead to a stranger.
create table if not exists public.retired_handles (
  handle   text primary key,
  host_id  uuid references public.profiles (id) on delete set null, -- null: the account was deleted
  until    timestamptz not null
);
create index if not exists retired_handles_host on public.retired_handles (host_id);
alter table public.retired_handles enable row level security;
-- No policies and no grants: only the trigger and handle_taken() below read or write it.
revoke all on public.retired_handles from public, anon, authenticated, service_role;

create or replace function public.keep_old_handle() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.handle is not null then
      perform pg_advisory_xact_lock(hashtext('handle' || old.handle));
      insert into public.retired_handles (handle, host_id, until) values (old.handle, null, now() + interval '12 months')
        on conflict (handle) do update set host_id = null, until = excluded.until;
    end if;
    return old;
  end if;
  if new.handle is null or (tg_op = 'UPDATE' and new.handle is not distinct from old.handle) then return new; end if;
  -- One at a time per name, in a fixed order. Otherwise someone could take a name in the moment its owner gives it up.
  perform pg_advisory_xact_lock(hashtext('handle' || x.n)) from (
    select u.n from unnest(array[new.handle, case when tg_op = 'UPDATE' then old.handle end]) as u(n) where u.n is not null order by 1) x;
  -- Same error code as a name in use, so every version of the app says "That link name is taken".
  if exists (select 1 from public.retired_handles r where r.handle = new.handle and r.until > now() and r.host_id is distinct from new.id) then
    raise exception 'link name is kept for its last owner' using errcode = '23505';
  end if;
  if tg_op = 'UPDATE' and old.handle is not null then
    insert into public.retired_handles (handle, host_id, until) values (old.handle, old.id, now() + interval '12 months')
      on conflict (handle) do update set host_id = excluded.host_id, until = excluded.until;
    -- At most 5 per host (the newest), so nobody can hoard names by renaming again and again.
    delete from public.retired_handles r where r.host_id = old.id and r.handle not in (
      select k.handle from public.retired_handles k where k.host_id = old.id order by k.until desc, (k.handle = old.handle) desc limit 5);
  end if;
  delete from public.retired_handles r where r.handle = new.handle or r.until <= now();
  return new;
end $$;
revoke execute on function public.keep_old_handle() from public, anon, authenticated;
drop trigger if exists profiles_keep_old_handle on public.profiles;
create trigger profiles_keep_old_handle before update of handle or delete on public.profiles
  for each row execute function public.keep_old_handle();
drop trigger if exists profiles_check_new_handle on public.profiles;
create trigger profiles_check_new_handle before insert on public.profiles
  for each row execute function public.keep_old_handle();

-- 2. Nobody can download the list of hosts any more. The name check asks about one name at a time.
create or replace function public.handle_taken(p_handle text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.handle = lower(p_handle) and p.id is distinct from auth.uid())
      or exists (select 1 from public.retired_handles r where r.handle = lower(p_handle) and r.until > now() and r.host_id is distinct from auth.uid())
$$;
revoke execute on function public.handle_taken(text) from public, anon;
grant execute on function public.handle_taken(text) to authenticated;

drop view if exists public.public_profiles;
revoke all on public.event_types from anon;
drop policy if exists event_types_public_read on public.event_types;
drop policy if exists event_types_owner_read on public.event_types;
create policy event_types_owner_read on public.event_types for select using ((select auth.uid()) = host_id);

-- 3. Counted visits: at most 20,000 a day for the whole site, and none while the table is over 200 MB, so they can never
--    fill the free database (500 MB). Counting stops then; booking does not.
create or replace function public.add_events(p_session text, p_width text, p_events jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare total int;
begin
  delete from public.events where id in (select e.id from public.events e where e.ts < now() - interval '13 months' limit 100);
  insert into public.rate_limits as r (key, hits, expires_at) values ('events:day', jsonb_array_length(p_events), now() + interval '1 day')
    on conflict (key) do update set
      hits = case when r.expires_at <= now() then excluded.hits else least(r.hits, 1000000) + excluded.hits end,
      expires_at = case when r.expires_at <= now() then excluded.expires_at else r.expires_at end
    returning r.hits into total;
  if total > 20000 or pg_total_relation_size('public.events') > 200 * 1024 * 1024 then return; end if;
  insert into public.events (name, props, session, width, host_id)
    select x.name, coalesce(x.props, '{}'), p_session, p_width, (select p.id from public.profiles p where p.handle = x.handle)
    from jsonb_to_recordset(p_events) as x(name text, props jsonb, handle text);
end $$;
revoke execute on function public.add_events(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.add_events(text, text, jsonb) to service_role;

-- 4. "I'm attending": the signed-in person's email goes in the request body, never in an address that lands in a log.
create index if not exists bookings_guest_email on public.bookings (lower(guest_email));
create or replace function public.bookings_of_guest(p_email text) returns setof public.bookings
language sql stable security invoker set search_path = '' as $$
  select * from public.bookings b where lower(b.guest_email) = lower(p_email)
$$;
revoke execute on function public.bookings_of_guest(text) from public, anon, authenticated;
grant execute on function public.bookings_of_guest(text) to service_role;

-- 5. Where an in-person meeting happens. Same private table as the host's own meeting link: only people who book see it.
alter table public.meeting_details add column if not exists address text check (char_length(address) <= 200);

-- 6. Devices that get an alert when someone books, moves or cancels. Only the server touches this table.
create table if not exists public.push_devices (
  id          uuid primary key default gen_random_uuid(),
  host_id     uuid not null references public.profiles (id) on delete cascade,
  endpoint    text not null unique check (endpoint ~ '^https://[^\s<>"]+$' and char_length(endpoint) <= 1000),
  p256dh      text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth        text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  created_at  timestamptz not null default now()
);
create index if not exists push_devices_host on public.push_devices (host_id, created_at);
alter table public.push_devices enable row level security;
revoke all on public.push_devices from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.push_devices to service_role;

notify pgrst, 'reload schema';
