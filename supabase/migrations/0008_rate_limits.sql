-- Avasara schema v1.7: abuse limits for the public guest functions (slots, book, manage).
-- Fixed-window counters. Keys are keyed hashes (HMAC) made by the server: no IP address or email is ever stored here.
-- Only the server functions can use them, and only through take_limits(). Numbers live in _shared/guard.ts.

create table public.rate_limits (
  key         text primary key check (char_length(key) <= 100),
  hits        int not null default 1,
  expires_at  timestamptz not null
);
create index on public.rate_limits (expires_at);
alter table public.rate_limits enable row level security;
-- No policies and no grants: invisible through the API, even to the server's own role.
revoke all on public.rate_limits from public, anon, authenticated, service_role;

-- Counts one attempt against each key, in order, and stops at the first one over its limit.
-- Returns 0 when allowed, otherwise the position (1, 2, ...) of the limit that was reached.
-- One atomic upsert per key, so simultaneous requests can't slip past together.
-- Callers must pass keys in a fixed order of kinds (no deadlocks).
create function public.take_limits(p_keys text[], p_limits int[], p_seconds int[]) returns int
language plpgsql security definer set search_path = '' as $$
declare
  n int;
begin
  -- Housekeeping: each call removes a few expired counters.
  delete from public.rate_limits where key in (
    select r.key from public.rate_limits r where r.expires_at < now() order by r.expires_at limit 20 for update skip locked);
  for i in 1 .. coalesce(array_length(p_keys, 1), 0) loop
    insert into public.rate_limits as r (key, hits, expires_at)
      values (p_keys[i], 1, now() + make_interval(secs => p_seconds[i]))
      on conflict (key) do update set
        hits = case when r.expires_at <= now() then 1 else least(r.hits, 1000000) + 1 end,
        expires_at = case when r.expires_at <= now() then excluded.expires_at else r.expires_at end
      returning r.hits into n;
    if n > p_limits[i] then return i; end if;
  end loop;
  return 0;
end $$;
revoke execute on function public.take_limits(text[], int[], int[]) from public, anon, authenticated;
grant execute on function public.take_limits(text[], int[], int[]) to service_role;
