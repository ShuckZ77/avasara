-- Avasara schema v1.2: host actions that change several rows, each as ONE transaction (all or nothing).
-- SECURITY INVOKER: they run with the signed-in host's own rights, so every RLS policy and column grant
-- from 0001/0002 still applies. auth.uid() picks the host; no function takes a host id from the browser.
-- Called from the app with supabase.rpc(). Docs: https://supabase.com/docs/guides/database/functions

-- Replace the host's weekly hours. p_weekly: [{"weekday":1,"start_min":540,"end_min":1020}, ...]
create function public.save_hours(p_weekly jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if jsonb_typeof(p_weekly) <> 'array' or jsonb_array_length(p_weekly) = 0 or jsonb_array_length(p_weekly) > 50 then
    raise exception 'hours must be a list of 1 to 50 ranges' using errcode = '23514';
  end if;
  delete from public.availability_weekly where host_id = uid;
  insert into public.availability_weekly (host_id, weekday, start_min, end_min)
    select uid, x.weekday, x.start_min, x.end_min
    from jsonb_to_recordset(p_weekly) as x(weekday smallint, start_min smallint, end_min smallint);
end $$;

-- Replace the host's whole days off. p_days: local dates in the host's time zone.
create function public.set_days_off(p_days date[]) returns void
language plpgsql security invoker set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if coalesce(cardinality(p_days), 0) > 366 then raise exception 'too many days off' using errcode = '23514'; end if;
  delete from public.availability_overrides where host_id = uid;
  insert into public.availability_overrides (host_id, day)
    select distinct uid, d from unnest(coalesce(p_days, '{}')) as d;
end $$;

-- Setup wizard finish: link name + name + time zone, weekly hours, first meeting type.
create function public.complete_setup(
  p_handle text, p_name text, p_time_zone text, p_weekly jsonb,
  p_event_slug text, p_event_title text, p_event_duration_min int, p_event_meeting text
) returns void
language plpgsql security invoker set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then raise exception 'name too short' using errcode = '23514'; end if;
  update public.profiles set handle = p_handle, name = trim(p_name), time_zone = p_time_zone where id = uid;
  if not found then raise exception 'no profile for this account' using errcode = '42501'; end if;
  perform public.save_hours(p_weekly);
  insert into public.event_types (host_id, slug, title, duration_min, meeting)
    values (uid, p_event_slug, trim(p_event_title), p_event_duration_min, p_event_meeting);
end $$;

-- Only signed-in hosts may call these (Postgres lets PUBLIC execute new functions by default).
revoke execute on function public.save_hours(jsonb), public.set_days_off(date[]),
  public.complete_setup(text, text, text, jsonb, text, text, int, text) from public, anon;
grant execute on function public.save_hours(jsonb), public.set_days_off(date[]),
  public.complete_setup(text, text, text, jsonb, text, text, int, text) to authenticated;
