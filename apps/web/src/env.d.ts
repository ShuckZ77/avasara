// Build-time settings (apps/web/.env.local locally, repository variables on CI). Public values only.
// https://vite.dev/guide/env-and-mode#intellisense-for-typescript
interface ImportMetaEnv {
  /** "supabase" to use the shared database; anything else (or unset) keeps local mode. */
  readonly VITE_DATA_STORE?: string
  readonly VITE_SUPABASE_URL?: string
  /** Publishable (public) key. Never the secret / service_role key. */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
  /** Where the database lives, e.g. ap-northeast-1: server functions run next to it. Unset: nearest to the visitor. */
  readonly VITE_SUPABASE_REGION?: string
  /** "path" for clean links (hosts that serve the app for any path, e.g. Cloudflare); default: # links. */
  readonly VITE_ROUTER?: string
  /** Google OAuth web client ID (public). Enables Google's own sign-in button in cloud mode. */
  readonly VITE_GOOGLE_CLIENT_ID?: string
  /** Cloudflare Turnstile SITE key (public): turns on the bot check on the booking form. Never the secret key. */
  readonly VITE_TURNSTILE_SITE_KEY?: string
  /** Absolute URL of this site for link previews, e.g. https://avasara.app (default: the GitHub Pages URL). */
  readonly VITE_SITE_URL?: string
}
/** The year this build was made (vite.config.ts): the footer's copyright year. */
declare const __BUILD_YEAR__: number
interface ImportMeta {
  readonly env: ImportMetaEnv
}
