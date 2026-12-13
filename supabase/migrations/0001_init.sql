-- Avasara schema v1. Source of truth for every database (Supabase Postgres now; SQLite via Drizzle in P8).
-- Mirrors supabase/functions/_shared/core/model.ts. Docs: docs/modules/data.md
-- Row-level security is ON for every table (AGENTS.md rule 2). Times are UTC timestamptz (rule 3).
-- Supabase docs: https://supabase.com/docs/guides/database/postgres/row-level-security

create extension if not exists btree_gist; -- needed for the no-overlap constraint on bookings

-- ---------- profiles: one per host (and admin) ----------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  handle      text unique check (handle ~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$'),
  name        text not null default '' check (char_length(name) <= 80),
  headline    text check (char_length(headline) <= 120),
  time_zone   text not null default 'Asia/Kolkata',
  place       text,
  role        text not null default 'host' check (role in ('host', 'admin')),
  created_at  timestamptz not null default now()
);
comment on table public.profiles is 'Hosts. Public: handle, name, headline, place, time_zone. Owner: everything.';

-- ---------- event_types: bookable meetings ----------
create table public.event_types (
  id                 uuid primary key default gen_random_uuid(),
  host_id            uuid not null references public.profiles (id) on delete cascade,
  slug               text not null check (slug ~ '^[a-z0-9][a-z0-9-]*$'),
  title              text not null check (char_length(title) between 1 and 80),
  description        text check (char_length(description) <= 500),
  meeting            text not null default 'Google Meet',
  duration_min       int  not null check (duration_min between 5 and 480),
  interval_min       int  check (interval_min between 5 and 480),
  buffer_before_min  int  not null default 0 check (buffer_before_min >= 0),
  buffer_after_min   int  not null default 0 check (buffer_after_min >= 0),
  min_notice_min     int  not null default 120 check (min_notice_min >= 0),
  window_days        int  not null default 60 check (window_days between 1 and 365),
  daily_cap          int  check (daily_cap > 0),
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
  end_min    smallint check (end_min between 1 and 1440)
);
create index on public.availability_overrides (host_id, day);

-- ---------- bookings: owner-only; guests act through functions + a secret token ----------
create table public.bookings (
  id                 uuid primary key default gen_random_uuid(),
  host_id            uuid not null references public.profiles (id) on delete cascade,
  event_type_id      uuid not null references public.event_types (id) on delete restrict,
  guest_name         text not null check (char_length(guest_name) between 2 and 80),
  guest_email        text not null check (guest_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$'),
  guest_phone        text,
  notes              text check (char_length(notes) <= 1000),
  start_utc          timestamptz not null,
  end_utc            timestamptz not null,
  status             text not null default 'pending' check (status in ('pending', 'confirmed', 'cancelled', 'failed')),
  source             text,               -- whatsapp, instagram, direct ... (from ?src=)
  google_event_id    text,
  manage_token_hash  text not null,      -- sha-256 of the guest's secret link token; the token itself is never stored
  created_at         timestamptz not null default now(),
  check (end_utc > start_utc),
  -- The double-booking guard: two active bookings of one host can never overlap.
  constraint bookings_no_overlap exclude using gist (host_id with =, tstzrange(start_utc, end_utc) with &&)
    where (status in ('pending', 'confirmed'))
);
create index on public.bookings (host_id, start_utc);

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

-- Profiles: anyone can read (public booking pages); owners edit their own.
create policy profiles_public_read on public.profiles for select using (true);
create policy profiles_owner_write on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
create policy profiles_owner_insert on public.profiles for insert with check (auth.uid() = id);

-- Meeting types: active ones are public; owners see and edit all of theirs.
create policy event_types_public_read on public.event_types for select using (active or auth.uid() = host_id);
create policy event_types_owner_all on public.event_types for all using (auth.uid() = host_id) with check (auth.uid() = host_id);

-- Availability: owner only. Guests get free slots from the `slots` function (service role).
create policy weekly_owner_all on public.availability_weekly for all using (auth.uid() = host_id) with check (auth.uid() = host_id);
create policy overrides_owner_all on public.availability_overrides for all using (auth.uid() = host_id) with check (auth.uid() = host_id);

-- Bookings: the host reads and updates their own. Nobody inserts from the browser (the `book` function does).
create policy bookings_owner_read on public.bookings for select using (auth.uid() = host_id);
create policy bookings_owner_update on public.bookings for update using (auth.uid() = host_id) with check (auth.uid() = host_id);

-- Events: anyone may add an event; nobody reads them from the browser (insights are computed server-side).
create policy events_insert_only on public.events for insert with check (true);
