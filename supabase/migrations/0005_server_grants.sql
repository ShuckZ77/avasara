-- Avasara schema v1.4: exact rights for the server functions (slots, book, manage).
-- They run as service_role, which skips RLS but still needs table privileges. Least privilege: no deletes,
-- no changes to host settings, no re-assigning a booking to another host. Projects created after
-- 30 May 2026 grant service_role nothing on new tables (older ones grant everything), so grant exactly this.
-- Docs: https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically

-- Same pattern as 0002: take everything away (older projects grant all), then grant exactly what is needed.
revoke all on all tables in schema public from service_role;
grant usage on schema public to service_role;
-- Read one host's public setup and their active bookings to work out free times.
grant select on public.profiles, public.event_types, public.availability_weekly, public.availability_overrides to service_role;
-- Create bookings, and move or cancel them for a guest holding the private link.
grant select, insert on public.bookings to service_role;
grant update (start_utc, end_utc, status) on public.bookings to service_role;
-- Analytics (the future `track` function) only appends.
grant insert on public.events to service_role;
