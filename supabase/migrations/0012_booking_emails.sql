-- Avasara schema v1.11: booking emails from the host's own Gmail, to the host (plans/booking-emails-plan.md).
-- A SEPARATE Google key that holds only "send email as you" (gmail.send), never the calendar's: Google stops any key
-- that holds Gmail access when the person changes their password, and that must not break the calendar.
-- Stored ENCRYPTED like the calendar key, in a table nobody can reach through the API: only the server functions read it.
-- Hosts see just "on, off or needs reconnecting" through my_mail_status().
-- Docs: https://developers.google.com/workspace/gmail/api/auth/scopes

create table public.google_mail (
  host_id        uuid primary key references public.profiles (id) on delete cascade,
  enc_refresh    text not null check (char_length(enc_refresh) <= 2000),   -- base64(iv || ciphertext)
  google_email   text not null check (char_length(google_email) between 3 and 254), -- the emails go to this address only
  notify         boolean not null default true,                            -- off = paused; the key is kept for turning back on
  status         text not null default 'ok' check (status in ('ok', 'broken')), -- broken = revoked/expired: ask to reconnect
  connected_at   timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
alter table public.google_mail enable row level security;
-- No policies and no grants for anon/authenticated: invisible through the API.
revoke all on public.google_mail from anon, authenticated;
grant select, insert, update, delete on public.google_mail to service_role;

-- What a host may know about their own booking emails: set up or not, on or off, healthy or not, which address.
create function public.my_mail_status() returns table (connected boolean, notify boolean, status text, google_email text)
language sql stable security definer set search_path = '' as $$
  select true, m.notify, m.status, m.google_email from public.google_mail m where m.host_id = auth.uid()
  union all
  select false, false, null, null where not exists (select 1 from public.google_mail m where m.host_id = auth.uid())
$$;
revoke execute on function public.my_mail_status() from public, anon;
grant execute on function public.my_mail_status() to authenticated;
