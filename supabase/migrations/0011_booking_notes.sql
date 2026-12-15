-- Avasara schema v1.10: the host's private note on a booking (references, links, reminders to self).
-- Its own table, so no guest function that reads bookings can ever pass it on by mistake. Written only by the
-- host-actions function, which also copies it to the host's Google Sheet.

create table public.booking_notes (
  booking_id  uuid primary key references public.bookings (id) on delete cascade,
  host_id     uuid not null references public.profiles (id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 2000),
  updated_at  timestamptz not null default now()
);
create index on public.booking_notes (host_id);
alter table public.booking_notes enable row level security;
create policy booking_notes_owner_read on public.booking_notes for select using ((select auth.uid()) = host_id);
revoke all on public.booking_notes from public, anon, authenticated, service_role;
grant select on public.booking_notes to authenticated;
grant select, insert, update, delete on public.booking_notes to service_role;
