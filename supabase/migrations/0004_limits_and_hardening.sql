-- Avasara schema v1.3: abuse limits and hardening from the 14 Dec security review.
-- 1. Row caps per host: anyone with a Google account can sign in, so a signed-in user must not be able to
--    fill the database by looping inserts. Real hosts are far below these numbers.
-- 2. Hosts can't read the guest manage-link hash (column-level select on bookings).
-- 3. Older projects: future tables/functions/sequences get no automatic browser rights.
-- Docs: https://www.postgresql.org/docs/current/sql-alterdefaultprivileges.html

create function public.enforce_row_cap() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  cap int := tg_argv[0]::int;
  n int;
begin
  -- Only browser roles are capped; server functions (service role) and migrations are not.
  if current_user not in ('anon', 'authenticated') then return new; end if;
  execute format('select count(*) from %I.%I where host_id = $1', tg_table_schema, tg_table_name) into n using new.host_id;
  if n >= cap then
    raise exception 'limit reached: % rows in %', cap, tg_table_name using errcode = '23514';
  end if;
  return new;
end $$;
revoke execute on function public.enforce_row_cap() from public, anon, authenticated;

create trigger event_types_cap before insert on public.event_types
  for each row execute function public.enforce_row_cap('50');
create trigger availability_weekly_cap before insert on public.availability_weekly
  for each row execute function public.enforce_row_cap('50');   -- save_hours sends at most 50
create trigger availability_overrides_cap before insert on public.availability_overrides
  for each row execute function public.enforce_row_cap('400');  -- set_days_off sends at most 366

-- Hosts read their bookings, but not the hash of the guest's private manage link (nor the calendar id).
revoke select on public.bookings from authenticated;
grant select (id, host_id, event_type_id, guest_name, guest_email, guest_phone, notes, start_utc, end_utc, status, source, created_at)
  on public.bookings to authenticated;

-- Projects created before May 2026 grant browser roles everything on NEW objects; stop that for anything
-- added later by migrations (each migration grants exactly what it needs, like 0002).
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
-- Postgres also lets PUBLIC (everyone) execute new functions. That default is global, and per-schema rules can
-- only add rights, so the revoke must be global (for the role running migrations). Migrations grant execute explicitly.
alter default privileges revoke execute on functions from public;
revoke all on all sequences in schema public from anon, authenticated;
