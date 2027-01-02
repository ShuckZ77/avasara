-- Avasara schema v1.15: own questions, how late guests may change, who came, "Still coming?", and guest sign-in with
-- Google per meeting. Run AFTER 0015 and after the matching code is live. Safe to run twice.

-- 0. Stops here, changing nothing, when 0015 has not been run yet.
do $do$ begin
  if to_regclass('public.push_devices') is null then raise exception 'Run 0015 first, then this file again.'; end if;
end $do$;

-- 1. Per meeting type: set by the host, shown to guests by the server.
alter table public.event_types add column if not exists change_notice_min int not null default 1440 check (change_notice_min in (0, 60, 120, 240, 720, 1440, 2880));
alter table public.event_types add column if not exists questions jsonb not null default '[]' check (
  case when jsonb_typeof(questions) = 'array' then jsonb_array_length(questions) <= 5 and char_length(questions::text) <= 6000 else false end);
alter table public.event_types add column if not exists guest_google boolean not null default false;

-- 2. Per booking.
-- The rule as it was when the guest booked. Null: until the start (every booking made before this, and any the host moves).
alter table public.bookings add column if not exists change_notice_min int check (change_notice_min between 0 and 2880);
-- [{ "q": "the question as the guest saw it", "a": "their answer" }]. Same protection as notes: the host and the server only.
alter table public.bookings add column if not exists answers jsonb check (
  case when answers is null then true when jsonb_typeof(answers) = 'array' then jsonb_array_length(answers) <= 5 and char_length(answers::text) <= 14000 else false end);
-- The guest's email was proven by Google when they booked.
alter table public.bookings add column if not exists guest_verified boolean not null default false;
-- The guest said "I can't come" after the time to change had passed. Set by the server, together with the cancelling.
alter table public.bookings add column if not exists late_cancel boolean not null default false;
-- "Yes, I'm coming", for a meeting at this start time. After a move the times differ, so an old yes no longer counts.
alter table public.bookings add column if not exists coming_start timestamptz;
-- Did they come? Null: not marked. The server clears it when the booking moves: a new time has not happened yet.
alter table public.bookings add column if not exists attended boolean;

grant select (answers, guest_verified, late_cancel, coming_start, attended) on public.bookings to authenticated;
grant update (change_notice_min, late_cancel, coming_start, attended) on public.bookings to service_role;

-- 3. The host's own mark. A function, because hosts may change nothing else on a booking except cancelling it.
create or replace function public.mark_attended(p_booking uuid, p_came boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.bookings set attended = p_came
    where id = p_booking and host_id = auth.uid() and status = 'confirmed' and start_utc <= now();
  if not found then raise exception 'booking not found' using errcode = 'P0002'; end if;
end $$;
revoke execute on function public.mark_attended(uuid, boolean) from public, anon;
grant execute on function public.mark_attended(uuid, boolean) to authenticated;

create or replace function public.schema_version() returns int language sql immutable set search_path = '' as 'select 16';
revoke execute on function public.schema_version() from public, anon;
grant execute on function public.schema_version() to authenticated, service_role;

notify pgrst, 'reload schema';
