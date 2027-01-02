-- Your numbers as the owner. Only reads; changes nothing. Paste into Supabase -> SQL Editor -> Run.
-- FIRST: put your own link name(s) in the line below, so your test account and test bookings are not counted.
-- (Only in the SQL Editor. This file is public: never save a real name, email or account ID here.)
-- One row per week (Monday to Sunday, UTC), newest first. No names or emails.
--   Hosts who JOINED that week: new_hosts ... active_in_week_4. Empty = too early to say.
--     google_connected_now: connected today; a host who disconnected again is not in it.
--     first_booking_within_7_days / active_in_week_4: someone booked them in their first 7 days / in days 22 to 28.
--   What HAPPENED that week: the rest. The four guest steps count visits (one browser tab), from 15 Dec 2026, and only
--     visitors who allow counting, so bookings_made is higher than visits_booked. opened_to_booked_percent is between them.
with mine as (
  select id from public.profiles where handle in ('put-your-link-name-here')
),
weeks as (
  select generate_series(date_trunc('week', now()) - interval '11 weeks', date_trunc('week', now()), interval '1 week') as week
),
hosts as (
  select date_trunc('week', p.created_at) as week, p.handle is not null as finished,
    exists (select 1 from public.google_tokens t where t.host_id = p.id and t.status = 'ok') as google,
    exists (select 1 from public.bookings b where b.host_id = p.id and b.created_at < p.created_at + interval '7 days') as booked_7d,
    exists (select 1 from public.bookings b where b.host_id = p.id and b.created_at >= p.created_at + interval '21 days' and b.created_at < p.created_at + interval '28 days') as active_w4
  from public.profiles p where p.id not in (select id from mine)
),
joined as (
  select week, count(*) as n, count(*) filter (where finished) as finished, count(*) filter (where google) as google,
    count(*) filter (where booked_7d) as booked_7d, count(*) filter (where active_w4) as active_w4
  from hosts group by week
),
visits as (
  select date_trunc('week', min(e.ts)) as week, bool_or(e.name = 'booking_page_opened') as opened, bool_or(e.name = 'time_picked') as picked,
    bool_or(e.name = 'details_started') as details, bool_or(e.name = 'booking_completed') as booked
  from public.events e
  where e.host_id is not null and e.host_id not in (select id from mine)
  group by e.session, e.host_id
),
funnel as (
  select week, count(*) as opened, count(*) filter (where picked) as picked, count(*) filter (where details) as details, count(*) filter (where booked) as booked
  from visits where opened group by week
),
made as (
  select date_trunc('week', b.created_at) as week, count(*) as n, count(*) filter (where b.status = 'cancelled') as cancelled, count(distinct b.host_id) as hosts
  from public.bookings b where b.host_id not in (select id from mine) group by 1
),
front as (
  select date_trunc('week', e.ts) as week, count(distinct e.session) as n
  from public.events e where e.name = 'page_viewed' and e.props ->> 'path' = '/' group by 1
)
select
  w.week::date                                                                    as week_starting,
  coalesce(j.n, 0)                                                                as new_hosts,
  coalesce(j.finished, 0)                                                         as of_those_finished_setup,
  coalesce(j.google, 0)                                                           as google_connected_now,
  case when w.week + interval '14 days' <= now() then coalesce(j.booked_7d, 0) end as first_booking_within_7_days,
  case when w.week + interval '35 days' <= now() then coalesce(j.active_w4, 0) end as active_in_week_4,
  coalesce(r.n, 0)                                                                as front_page_visits,
  coalesce(f.opened, 0)                                                           as booking_page_visits,
  coalesce(f.picked, 0)                                                           as visits_picked_a_time,
  coalesce(f.details, 0)                                                          as visits_started_details,
  coalesce(f.booked, 0)                                                           as visits_booked,
  round(100.0 * f.booked / nullif(f.opened, 0))                                   as opened_to_booked_percent,
  coalesce(m.n, 0)                                                                as bookings_made,
  coalesce(m.cancelled, 0)                                                        as later_cancelled,
  coalesce(m.hosts, 0)                                                            as hosts_with_a_booking
from weeks w
left join joined j on j.week = w.week
left join funnel f on f.week = w.week
left join made m on m.week = w.week
left join front r on r.week = w.week
order by w.week desc;
