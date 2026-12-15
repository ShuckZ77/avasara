-- Avasara schema v1.9: keys for the public API (the `api` function). Docs: /developers
-- The key itself is shown once, when it is made, and never stored: only its SHA-256. Hosts make and remove their own.

create table public.api_keys (
  id            uuid primary key default gen_random_uuid(),
  host_id       uuid not null references public.profiles (id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 40),
  scope         text not null check (scope in ('read', 'full')),
  hint          text not null check (char_length(hint) = 8),   -- first letters, so the host can tell keys apart
  key_hash      text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz
);
create index on public.api_keys (host_id);
alter table public.api_keys enable row level security;
create policy api_keys_owner_read on public.api_keys for select using ((select auth.uid()) = host_id);
create policy api_keys_owner_delete on public.api_keys for delete using ((select auth.uid()) = host_id);
revoke all on public.api_keys from public, anon, authenticated, service_role;
-- A host sees everything about their keys except the hash, and can remove a key. New keys only through create_api_key().
grant select (id, host_id, name, scope, hint, created_at, last_used_at), delete on public.api_keys to authenticated;

-- Makes a key and returns it, this once. 244 random bits from Postgres' secure generator.
create function public.create_api_key(p_name text, p_scope text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  k text := 'avk_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if uid is null or not exists (select 1 from public.profiles where id = uid and handle is not null) then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('api_keys' || uid::text)); -- two tabs can't both make the last one
  if (select count(*) from public.api_keys where host_id = uid) >= 5 then
    raise exception 'limit reached: 5 keys' using errcode = '23514';
  end if;
  insert into public.api_keys (host_id, name, scope, hint, key_hash)
    values (uid, trim(p_name), p_scope, left(k, 8), encode(sha256(convert_to(k, 'UTF8')), 'hex'));
  return k;
end $$;
revoke execute on function public.create_api_key(text, text) from public, anon;
grant execute on function public.create_api_key(text, text) to authenticated;

-- For the `api` function: whose key is this? Notes when it was last used (at most once a minute).
create function public.use_api_key(p_hash text) returns table (key_id uuid, host_id uuid, scope text)
language plpgsql security definer set search_path = '' as $$
begin
  update public.api_keys k set last_used_at = now()
    where k.key_hash = p_hash and (k.last_used_at is null or k.last_used_at < now() - interval '1 minute');
  return query select k.id, k.host_id, k.scope from public.api_keys k where k.key_hash = p_hash;
end $$;
revoke execute on function public.use_api_key(text) from public, anon, authenticated;
grant execute on function public.use_api_key(text) to service_role;
