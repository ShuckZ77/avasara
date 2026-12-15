-- Your numbers as the owner. Only reads; changes nothing. Paste into Supabase -> SQL Editor -> Run.
-- One row per week, newest first. Visits are counted from 15 Dec 2026. No names or emails.
with weeks as (
  select generate_series(date_trunc('week', now()) - interval '11 weeks', date_trunc('week', now()), interval '1 week') as week
)
select
  w.week::date                                                                                             as week_starting,
  (select count(*) from public.profiles p where date_trunc('week', p.created_at) = w.week)                 as new_hosts,
  (select count(*) from public.profiles p where date_trunc('week', p.created_at) = w.week and p.handle is not null) as of_those_finished_setup,
  (select count(distinct e.session) from public.events e where e.name = 'page_viewed' and e.props ->> 'path' = '/' and date_trunc('week', e.ts) = w.week) as front_page_visits,
  (select count(distinct e.session) from public.events e where e.name = 'booking_page_opened' and e.host_id is not null and date_trunc('week', e.ts) = w.week) as booking_page_visits,
  (select count(*) from public.bookings b where date_trunc('week', b.created_at) = w.week)                 as bookings_made,
  (select count(*) from public.bookings b where date_trunc('week', b.created_at) = w.week and b.status = 'cancelled') as later_cancelled,
  (select count(distinct b.host_id) from public.bookings b where date_trunc('week', b.created_at) = w.week) as hosts_with_a_booking
from weeks w
order by w.week desc;
