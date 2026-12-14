-- Avasara schema v1.1: explicit grants for the browser roles (anon = guest, authenticated = signed-in host).
-- Why: since 30 May 2026 new Supabase projects no longer grant anon/authenticated anything on new public tables,
-- while older projects grant everything. This file sets the exact same rights under both defaults:
-- take everything away, then grant only what the app needs. RLS policies (0001) still decide which ROWS.
-- Docs: https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically
--       https://supabase.com/docs/guides/api/hardening-data-api

revoke all on all tables in schema public from anon, authenticated;

-- Guests (anon): public host info and active meeting types only. Free slots and booking go through
-- server functions (service role), never these tables.
grant select on public.public_profiles to anon;
grant select on public.event_types to anon;

-- Hosts (authenticated): RLS limits every row to their own.
grant select on public.public_profiles to authenticated;
grant select on public.profiles to authenticated;
grant insert (id, handle, name, headline, time_zone, place) on public.profiles to authenticated; -- never role
grant update (handle, name, headline, time_zone, place) on public.profiles to authenticated;
grant select, insert, update, delete on public.event_types to authenticated;
grant select, insert, update, delete on public.availability_weekly to authenticated;
grant select, insert, update, delete on public.availability_overrides to authenticated;
grant select on public.bookings to authenticated;
grant update (status) on public.bookings to authenticated; -- cancel only (policy bookings_owner_cancel)
-- public.events: nothing. Only the `track` server function writes analytics.
