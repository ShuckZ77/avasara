// Human-readable schema for the Database page. Mirrors supabase/migrations/0001_init.sql.
import type { TableName } from './rows'

export interface ColumnInfo { name: string; type: string; note?: string }
export interface TableInfo { name: TableName; purpose: string; access: string; columns: ColumnInfo[] }

export const SCHEMA: TableInfo[] = [
  {
    name: 'profiles', purpose: 'One row per host (and admin).', access: 'Public: handle, name, headline. Owner: everything.',
    columns: [
      { name: 'id', type: 'uuid', note: 'primary key = the sign-in account' },
      { name: 'handle', type: 'text', note: 'unique link name, a-z 0-9 -' },
      { name: 'name', type: 'text' }, { name: 'headline', type: 'text' },
      { name: 'time_zone', type: 'text', note: 'IANA, e.g. Asia/Kolkata' }, { name: 'place', type: 'text' },
      { name: 'role', type: 'text', note: 'host | admin' }, { name: 'created_at', type: 'timestamptz' },
    ],
  },
  {
    name: 'event_types', purpose: 'Bookable meetings.', access: 'Owner only; guests get the active ones from our server.',
    columns: [
      { name: 'id', type: 'uuid' }, { name: 'host_id', type: 'uuid', note: '→ profiles.id' },
      { name: 'slug', type: 'text', note: 'unique per host' }, { name: 'title', type: 'text' }, { name: 'description', type: 'text' },
      { name: 'meeting', type: 'text', note: 'Google Meet, phone…' }, { name: 'duration_min', type: 'int' }, { name: 'interval_min', type: 'int' },
      { name: 'buffer_before_min', type: 'int' }, { name: 'buffer_after_min', type: 'int' }, { name: 'min_notice_min', type: 'int' },
      { name: 'window_days', type: 'int' }, { name: 'daily_cap', type: 'int' }, { name: 'active', type: 'boolean' }, { name: 'created_at', type: 'timestamptz' },
      { name: 'change_notice_min', type: 'int', note: 'guests may change until this many minutes before' }, { name: 'questions', type: 'jsonb', note: 'up to 5 own questions' },
      { name: 'guest_google', type: 'boolean', note: 'guests must sign in with Google' },
    ],
  },
  {
    name: 'availability_weekly', purpose: 'Working hours per weekday, in the host’s time zone.', access: 'Owner only (slots come from a server function).',
    columns: [
      { name: 'id', type: 'bigint' }, { name: 'host_id', type: 'uuid' }, { name: 'weekday', type: 'smallint', note: '0 = Sunday' },
      { name: 'start_min', type: 'smallint', note: 'minutes after midnight' }, { name: 'end_min', type: 'smallint', note: '1440 = midnight' },
    ],
  },
  {
    name: 'availability_overrides', purpose: 'Days off or special hours for one date.', access: 'Owner only.',
    columns: [
      { name: 'id', type: 'bigint' }, { name: 'host_id', type: 'uuid' }, { name: 'day', type: 'date' },
      { name: 'start_min', type: 'smallint', note: 'null = day off' }, { name: 'end_min', type: 'smallint' },
    ],
  },
  {
    name: 'bookings', purpose: 'Every booking. The database refuses overlapping active bookings of one host.', access: 'Owner only. Guests act through functions + a secret link.',
    columns: [
      { name: 'id', type: 'uuid' }, { name: 'host_id', type: 'uuid' }, { name: 'event_type_id', type: 'uuid' },
      { name: 'guest_name', type: 'text' }, { name: 'guest_email', type: 'text' }, { name: 'guest_phone', type: 'text' }, { name: 'notes', type: 'text' },
      { name: 'start_utc', type: 'timestamptz', note: 'always UTC' }, { name: 'end_utc', type: 'timestamptz' },
      { name: 'status', type: 'text', note: 'pending | confirmed | cancelled | failed' }, { name: 'source', type: 'text', note: 'whatsapp, instagram…' },
      { name: 'google_event_id', type: 'text' }, { name: 'manage_token_hash', type: 'text', note: 'SHA-256 of the guest link token; token never stored' },
      { name: 'created_at', type: 'timestamptz' },
      { name: 'change_notice_min', type: 'int', note: 'the rule when it was booked; null = until the start' }, { name: 'answers', type: 'jsonb' },
      { name: 'late_cancel', type: 'boolean', note: "“I can't come” after the limit" }, { name: 'attended', type: 'boolean', note: 'null = not marked' },
      { name: 'coming_start', type: 'timestamptz', note: 'the start the guest said yes to' },
      { name: 'guest_verified', type: 'boolean', note: 'Google proved the guest’s email' },
    ],
  },
]
