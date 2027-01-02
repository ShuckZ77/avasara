// Facts shown on /developers. Tests compare them with the real API and public/openapi.json (supabase/functions/_shared/developer-docs.test.ts).

/** [call, what it does, which key it needs] */
export const ENDPOINTS: [string, string, 'Read' | 'Full'][] = [
  ['GET /me', 'Whose key this is', 'Read'],
  ['GET /meetings', 'Your meeting types and their names', 'Read'],
  ['GET /free-times', 'Free start times: meeting, from, to (up to 31 days)', 'Read'],
  ['GET /bookings', 'Bookings: from, to, status (up to 100 at a time)', 'Read'],
  ['GET /bookings/{id}', 'One booking', 'Read'],
  ['POST /bookings', 'Book a free time', 'Full'],
  ['POST /bookings/{id}/move', 'Move it to another free time: start', 'Full'],
  ['POST /bookings/{id}/cancel', 'Cancel it', 'Full'],
]

/** [HTTP status, our code, meaning] */
export const ERRORS: [number, string, string][] = [
  [400, 'AVA-2005', 'Something in the request is wrong; the message says what'],
  [401, 'AVA-6001', 'The key is missing, wrong or removed'],
  [403, 'AVA-6002', 'This key can only read'],
  [404, 'AVA-2002', 'No active meeting type has that name'],
  [404, 'AVA-2007', 'That booking was not found'],
  [404, 'AVA-6003', 'There is nothing at that address'],
  [409, 'AVA-3001', 'That time was just taken, or you already booked it'],
  [409, 'AVA-3005', 'That time can’t be booked: outside hours, too soon or too far ahead'],
  [409, 'AVA-3007', 'That booking was cancelled, so it can’t be moved'],
  [409, 'AVA-3009', 'Booking is paused: your Google Calendar connection has been broken for 48 hours. Reconnect it on My Home'],
  [429, 'AVA-3004', 'Too many requests; wait and try again'],
]
