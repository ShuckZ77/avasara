-- Page problems and where new hosts came from, last 30 days. Only reads; changes nothing. No names or emails.
-- Paste into Supabase -> SQL Editor -> Run. Only visitors who allow counting are in it.
select 'page problem' as what, coalesce(props ->> 'path', '?') || ' (' || coalesce(props ->> 'code', '?') || ')' as detail,
  count(*) as times, count(distinct session) as visits, max(ts)::date as last_day
from public.events where name = 'page_failed' and ts > now() - interval '30 days' group by 2
union all
select 'new host from', coalesce(props ->> 'src', 'not known'), count(*), count(distinct session), max(ts)::date
from public.events where name = 'host_signed_in' and props ->> 'new_host' = 'true' and ts > now() - interval '30 days' group by 2
union all
select 'setup finished from', coalesce(props ->> 'src', 'not known'), count(*), count(distinct session), max(ts)::date
from public.events where name = 'setup_completed' and ts > now() - interval '30 days' group by 2
order by 1, 3 desc;
