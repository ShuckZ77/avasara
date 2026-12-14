-- Avasara schema v1. Source of truth for every database (Supabase Postgres now; SQLite via Drizzle in P8).
-- Mirrors supabase/functions/_shared/core/model.ts. Docs: docs/modules/data.md
-- Row-level security is ON for every table (AGENTS.md rule 2). Times are UTC timestamptz (rule 3).
-- Supabase docs: https://supabase.com/docs/guides/database/postgres/row-level-security

-- Supabase keeps extensions in their own schema (linter rule 0014). Docs: https://supabase.com/docs/guides/database/database-linter?lint=0014_extension_in_public
create extension if not exists btree_gist with schema extensions; -- needed for the no-overlap constraint on bookings

-- ---------- profiles: one per host (and admin) ----------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  handle      text unique check (
                handle ~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$'
                and handle not in ('app','admin','api','login','logout','setup','stats','settings','help','support','u','www',
                                   'avasara','privacy','terms','about','docs','status','db','b')),
  name        text not null default '' check (char_length(name) <= 80),
  headline    text check (char_length(headline) <= 120),
  time_zone   text not null default 'Asia/Kolkata' check (time_zone ~ '^[A-Za-z_]+(/[A-Za-z0-9_+-]+){0,2}$' and char_length(time_zone) <= 40),
  place       text check (char_length(place) <= 60),
  role        text not null default 'host' check (role in ('host', 'admin')),
  created_at  timestamptz not null default now()
);
comment on table public.profiles is 'Hosts. Public: handle, name, headline, place, time_zone. Owner: everything.';

-- ---------- event_types: bookable meetings ----------
create table public.event_types (
  id                 uuid primary key default gen_random_uuid(),
  host_id            uuid not null references public.profiles (id) on delete cascade,
  slug               text not null check (slug ~ '^[a-z0-9][a-z0-9-]{0,59}$'),
  title              text not null check (char_length(title) between 1 and 80),
  description        text check (char_length(description) <= 500),
  meeting            text not null default 'Google Meet' check (char_length(meeting) <= 40),
  duration_min       int  not null check (duration_min between 5 and 480),
  interval_min       int  check (interval_min between 5 and 480),
  buffer_before_min  int  not null default 0 check (buffer_before_min between 0 and 240),
  buffer_after_min   int  not null default 0 check (buffer_after_min between 0 and 240),
  min_notice_min     int  not null default 120 check (min_notice_min between 0 and 43200),
  window_days        int  not null default 60 check (window_days between 1 and 365),
  daily_cap          int  check (daily_cap between 1 and 100),
  active             boolean not null default true,
  created_at         timestamptz not null default now(),
  unique (host_id, slug)
);

-- ---------- availability: weekly hours + date overrides (minutes in the host's time zone) ----------
create table public.availability_weekly (
  id         bigint generated always as identity primary key,
  host_id    uuid not null references public.profiles (id) on delete cascade,
  weekday    smallint not null check (weekday between 0 and 6), -- 0 = Sunday
  start_min  smallint not null check (start_min between 0 and 1439),
  end_min    smallint not null check (end_min between 1 and 1440)   -- end <= start means overnight
);
create index on public.availability_weekly (host_id);

create table public.availability_overrides (
  id         bigint generated always as identity primary key,
  host_id    uuid not null references public.profiles (id) on delete cascade,
  day        date not null,
  start_min  smallint check (start_min between 0 and 1439), -- both null = day off
  end_min    smallint check (end_min between 1 and 1440),
  check ((start_min is null) = (end_min is null))
);
create index on public.availability_overrides (host_id, day);

-- ---------- bookings: owner-only; guests act through functions + a secret token ----------
create table public.bookings (
  id                 uuid primary key default gen_random_uuid(),
  host_id            uuid not null references public.profiles (id) on delete cascade,
  event_type_id      uuid not null references public.event_types (id) on delete restrict,
  guest_name         text not null check (char_length(guest_name) between 2 and 80),
  guest_email        text not null check (char_length(guest_email) <= 254 and guest_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$'),
  guest_phone        text check (guest_phone ~ '^\+?[0-9 ()-]{7,20}$'),
  notes              text check (char_length(notes) <= 1000),
  start_utc          timestamptz not null,
  end_utc            timestamptz not null,
  status             text not null default 'pending' check (status in ('pending', 'confirmed', 'cancelled', 'failed')),
  source             text check (source ~ '^[a-z0-9_-]{1,20}$'),  -- whatsapp, instagram, direct ... (from ?src=)
  google_event_id    text,
  manage_token_hash  text not null,      -- sha-256 of the guest's secret link token; the token itself is never stored
  created_at         timestamptz not null default now(),
  check (end_utc > start_utc),
  -- The double-booking guard: two active bookings of one host can never overlap.
  constraint bookings_no_overlap exclude using gist (host_id with =, tstzrange(start_utc, end_utc) with &&)
    where (status in ('pending', 'confirmed'))
);
create index on public.bookings (host_id, start_utc);
create index on public.bookings (event_type_id); -- foreign key index (linter 0001)

-- ---------- events: privacy-first product analytics (docs/modules/analytics.md) ----------
create table public.events (
  id       bigint generated always as identity primary key,
  name     text not null check (name ~ '^[a-z_]{3,40}$'),
  props    jsonb not null default '{}' check (pg_column_size(props) < 2048),
  session  text not null check (char_length(session) <= 16),
  width    text check (width in ('phone', 'tablet', 'desktop')),
  host_id  uuid references public.profiles (id) on delete set null,
  ts       timestamptz not null default now()
);
create index on public.events (host_id, ts);

-- ---------- Row-level security ----------
alter table public.profiles               enable row level security;
alter table public.event_types            enable row level security;
alter table public.availability_weekly    enable row level security;
alter table public.availability_overrides enable row level security;
alter table public.bookings               enable row level security;
alter table public.events                 enable row level security;

-- Policies call (select auth.uid()) so Postgres evaluates it once per query, not once per row (linter 0003):
-- https://supabase.com/docs/guides/database/postgres/row-level-security#call-functions-with-select

-- Profiles: owners read and edit their own row. Guests use the public_profiles view below (safe columns only,
-- finished profiles only), so roles and half-made accounts can't be listed.
create policy profiles_owner_read on public.profiles for select using ((select auth.uid()) = id);
create policy profiles_owner_write on public.profiles for update using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy profiles_owner_insert on public.profiles for insert with check ((select auth.uid()) = id);

-- Nobody can make themselves admin: role changes are allowed only for privileged server roles.
-- Fixed empty search_path (linter rule 0011): https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable
create function public.profiles_role_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' and new.role <> 'host' then
      raise exception 'role can only be set by the server' using errcode = '42501';
    elsif tg_op = 'UPDATE' and new.role is distinct from old.role then
      raise exception 'role can only be set by the server' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger profiles_role_guard before insert or update on public.profiles
  for each row execute function public.profiles_role_guard();

create view public.public_profiles as
  select id, handle, name, headline, place, time_zone from public.profiles where handle is not null;
comment on view public.public_profiles is 'What guests may see about hosts. Runs with the view owner rights, safe columns only. Read-only for browser roles.';

-- Meeting types: active ones are public; owners see and edit all of theirs (one policy per action, so reads have one rule).
create policy event_types_public_read on public.event_types for select using (active or (select auth.uid()) = host_id);
create policy event_types_owner_insert on public.event_types for insert with check ((select auth.uid()) = host_id);
create policy event_types_owner_update on public.event_types for update using ((select auth.uid()) = host_id) with check ((select auth.uid()) = host_id);
create policy event_types_owner_delete on public.event_types for delete using ((select auth.uid()) = host_id);

-- Availability: owner only. Guests get free slots from the `slots` function (service role).
create policy weekly_owner_all on public.availability_weekly for all using ((select auth.uid()) = host_id) with check ((select auth.uid()) = host_id);
create policy overrides_owner_all on public.availability_overrides for all using ((select auth.uid()) = host_id) with check ((select auth.uid()) = host_id);

-- Bookings: the host reads their own and may only cancel an active one (status column only, see grants). Nobody inserts from the
-- browser: the `book` function does, with the service role, after re-checking the slot.
create policy bookings_owner_read on public.bookings for select using ((select auth.uid()) = host_id);
create policy bookings_owner_cancel on public.bookings for update
  using ((select auth.uid()) = host_id and status in ('pending', 'confirmed'))
  with check ((select auth.uid()) = host_id and status = 'cancelled');

-- Events (analytics): no browser access at all. The `track` function inserts with the service role after
-- checking the event name + properties against docs/modules/analytics.md, setting ts/host_id itself,
-- and rate-limiting. RLS on with no policies = deny all for anon/authenticated.

-- ---------- Column and table grants (on top of RLS) ----------
-- Supabase grants anon/authenticated broad table rights by default; narrow them.
revoke all on public.profiles, public.bookings, public.events from anon;
revoke insert, update, delete on public.event_types, public.availability_weekly, public.availability_overrides from anon;
revoke all on public.events from authenticated;
revoke update on public.bookings from authenticated;
grant update (status) on public.bookings to authenticated;
revoke insert, delete on public.bookings from authenticated;
-- Column-level: hosts may write only these profile columns (never role). Table-level grants must be revoked first,
-- because a column revoke does nothing while the whole table is granted.
revoke insert, update, delete on public.profiles from authenticated;
grant insert (id, handle, name, headline, time_zone, place) on public.profiles to authenticated;
grant update (handle, name, headline, time_zone, place) on public.profiles to authenticated;
-- CRITICAL: the view runs with its owner's rights (it skips RLS), and Supabase's default grants include
-- INSERT/UPDATE/DELETE on views too. Without this revoke, anyone with the public key could edit or delete hosts.
revoke all on public.public_profiles from anon, authenticated;
grant select on public.public_profiles to anon, authenticated;
-- Supabase also grants TRUNCATE/REFERENCES/TRIGGER by default. TRUNCATE skips RLS, so take them away.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
