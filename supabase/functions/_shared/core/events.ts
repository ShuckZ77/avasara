// Product events: the only names and properties that may be recorded. Shared by the browser and the `track` function,
// so both drop anything else. Tracking plan: docs/modules/analytics.md. Never names, emails, phones, notes, exact times.
export const ALLOWED_EVENTS = {
  page_viewed: ['path'],
  cta_clicked: ['cta'],
  demo_booked: [],
  booking_page_opened: ['host_known', 'src'],
  event_type_selected: ['duration_min'],
  time_picked: ['part', 'days_ahead'],
  details_started: [],
  details_invalid: ['fields'],
  booking_completed: ['duration_min', 'days_ahead', 'tz_differs'],
  timezone_changed: [],
  part_of_day_switched: ['part'],
  theme_changed: ['theme'],
  host_signed_in: ['new_host', 'src'],
  setup_completed: ['days_per_week', 'duration_min', 'src'],
  page_failed: ['path', 'code'],
  link_shared: ['via'],
  guest_rescheduled: ['days_moved'],
  guest_cancelled: [],
} as const satisfies Record<string, readonly string[]>

/** Where a visitor came from: the `?src=` tag on a shared link, e.g. whatsapp. Same rule as bookings.source. */
export const SOURCE_PATTERN = /^[a-z0-9_-]{1,20}$/
