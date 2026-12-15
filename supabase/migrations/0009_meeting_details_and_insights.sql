-- Avasara schema v1.8
-- 1. meeting_details: the host's own meeting link (Zoom, Teams...) and their words for the calendar invite.
--    A separate table on purpose: event_types is readable by everyone, and a meeting link must reach only people who booked.
-- 2. Visits: add_events() (the `track` function) and my_page_views() (the host's Insights page).

alter table public.event_types add constraint event_types_id_host unique (id, host_id);

create table public.meeting_details (
  event_type_id  uuid primary key,
  host_id        uuid not null default auth.uid(),
  join_link      text check (char_length(join_link) <= 500 and join_link ~ '^https://[^\s<>"]+$'),
  invite_note    text check (char_length(invite_note) <= 500),
  -- A host can only describe their own meeting.
  foreign key (event_type_id, host_id) references public.event_types (id, host_id) on delete cascade
);
create index on public.meeting_details (host_id);
alter table public.meeting_details enable row level security;
create policy meeting_details_owner on public.meeting_details for all
  using ((select auth.uid()) = host_id) with check ((select auth.uid()) = host_id);
revoke all on public.meeting_details from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.meeting_details to authenticated;
grant select on public.meeting_details to service_role;

-- Saves a batch of anonymous events. The server function has already checked names and properties.
-- Time is the server's; the host comes from the link name. Events older than 13 months are removed as new ones arrive.
create function public.add_events(p_session text, p_width text, p_events jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.events where id in (select e.id from public.events e where e.ts < now() - interval '13 months' limit 100);
  insert into public.events (name, props, session, width, host_id)
    select x.name, coalesce(x.props, '{}'), p_session, p_width, (select p.id from public.profiles p where p.handle = x.handle)
    from jsonb_to_recordset(p_events) as x(name text, props jsonb, handle text);
end $$;
revoke execute on function public.add_events(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.add_events(text, text, jsonb) to service_role;
create index on public.events (ts);

-- The signed-in host's page visits for 8 weeks: per day (in their time zone) and source. Counts only.
create function public.my_page_views() returns table (day date, src text, views int)
language sql stable security definer set search_path = '' as $$
  select (e.ts at time zone p.time_zone)::date, coalesce(e.props ->> 'src', ''), count(distinct e.session)::int
  from public.events e join public.profiles p on p.id = e.host_id
  where e.host_id = auth.uid() and e.name = 'booking_page_opened' and e.ts > now() - interval '57 days'
  group by 1, 2 order by 1
$$;
revoke execute on function public.my_page_views() from public, anon;
grant execute on function public.my_page_views() to authenticated;
