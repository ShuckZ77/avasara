// Which data store this build uses. Local mode is the default so the demo and tests never need a network.
export interface CloudConfig { url: string; key: string; region?: string }

export function cloudConfig(env: ImportMetaEnv = import.meta.env): CloudConfig | null {
  const url = env.VITE_SUPABASE_URL?.trim()
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (env.VITE_DATA_STORE !== 'supabase' || !url || !key) return null
  // Guard rails: https only, and never a secret key in a browser build.
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url.replace(/\/+$/, ''))) throw new Error('VITE_SUPABASE_URL must look like https://<ref>.supabase.co')
  if (key.startsWith('sb_secret_')) throw new Error('A secret key must never be in the browser. Use the publishable key.')
  if (key.startsWith('eyJ') && jwtRole(key) === 'service_role') throw new Error('The service_role key must never be in the browser. Use the anon key.')
  const region = env.VITE_SUPABASE_REGION?.trim()
  return { url: url.replace(/\/+$/, ''), key, ...(region && /^[a-z0-9-]+$/.test(region) ? { region } : {}) }
}

/** The `role` claim of an older JWT-style Supabase key (no signature check: this only blocks mistakes). */
function jwtRole(key: string): string | undefined {
  try { return JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role } catch { return undefined }
}
