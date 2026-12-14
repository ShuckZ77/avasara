// Build-time settings (apps/web/.env.local locally, repository variables on CI). Public values only.
// https://vite.dev/guide/env-and-mode#intellisense-for-typescript
interface ImportMetaEnv {
  /** "supabase" to use the shared database; anything else (or unset) keeps local mode. */
  readonly VITE_DATA_STORE?: string
  readonly VITE_SUPABASE_URL?: string
  /** Publishable (public) key. Never the secret / service_role key. */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
}
interface ImportMeta {
  readonly env: ImportMetaEnv
}
