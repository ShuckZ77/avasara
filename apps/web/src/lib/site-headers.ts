// The safety headers every page gets. One list for _headers (vite.config.ts) and for pages made by a Pages Function, because
// Cloudflare does not apply _headers to those: https://developers.cloudflare.com/pages/configuration/headers/
export const SAFETY_HEADERS: Record<string, string> = {
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
}
