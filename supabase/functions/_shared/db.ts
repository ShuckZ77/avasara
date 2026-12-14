// Deno only (Supabase Edge Functions): the Db interface from booking-api.ts, backed by the service role.
// The server key comes from the function's environment, never from the browser or git.
// Keys: https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys
// Embedded filters: https://supabase.com/docs/reference/javascript/using-filters
import { createClient } from 'npm:@supabase/supabase-js@2'
import type { BookingRecord, Db } from './booking-api.ts'
import type { HostData } from './core/scheduling.ts'

/** New secret key (SUPABASE_SECRET_KEYS JSON, "default") first; the legacy service_role key as a fallback. */
function serverKey(): string {
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS')
  if (keys) {
    try {
      const k = JSON.parse(keys).default
      if (typeof k === 'string' && k) return k
    } catch { /* fall through */ }
  }
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (legacy) return legacy
  throw new Error('No server key in the function environment')
}

export const sb = createClient(Deno.env.get('SUPABASE_URL')!, serverKey(), {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
})

const EVENT_COLS = 'id,host_id,slug,title,description,meeting,duration_min,interval_min,buffer_before_min,buffer_after_min,min_notice_min,window_days,daily_cap,active,created_at'
const HOST = `id,handle,name,headline,time_zone,place,role,created_at,event_types(${EVENT_COLS}),availability_weekly(host_id,weekday,start_min,end_min),availability_overrides(host_id,day,start_min,end_min),bookings(id,start_utc,end_utc,status)`
const BOOKING = 'id,host_id,event_type_id,guest_name,guest_email,guest_phone,notes,start_utc,end_utc,status,source,manage_token_hash,created_at'

// deno-lint-ignore no-explicit-any
function toHostData(r: any): HostData {
  const { event_types, availability_weekly, availability_overrides, bookings, ...profile } = r
  return { profile, eventTypes: event_types ?? [], weekly: availability_weekly ?? [], overrides: availability_overrides ?? [], bookings: bookings ?? [] }
}

/** One request: the host, their setup, and only the bookings that can still block time. */
async function host(column: 'handle' | 'id', value: string, since: Date): Promise<HostData | null> {
  const { data, error } = await sb.from('profiles').select(HOST).eq(column, value)
    .gt('bookings.end_utc', since.toISOString()).in('bookings.status', ['pending', 'confirmed']).maybeSingle()
  if (error) throw error
  return data ? toHostData(data) : null
}

export const db: Db = {
  hostByHandle: (handle, since) => host('handle', handle, since),
  hostById: (id, since) => host('id', id, since),
  async bookingById(id) {
    const { data, error } = await sb.from('bookings').select(BOOKING).eq('id', id).maybeSingle()
    if (error) throw error
    return data as BookingRecord | null
  },
  async insertBooking(row) {
    const { error } = await sb.from('bookings').insert(row)
    if (error) throw error // { code: '23P01' } on overlap
  },
  async updateBooking(id, patch) {
    const { error } = await sb.from('bookings').update(patch).eq('id', id)
    if (error) throw error
  },
}
