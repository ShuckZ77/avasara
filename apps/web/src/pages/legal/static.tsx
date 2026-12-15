import { renderToStaticMarkup } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom'
import { Privacy } from './Privacy'
import { Terms } from './Terms'

/** Build-time only (apps/web/static-text.ts): a legal page as plain HTML. Never imported by the app itself. */
export function legalHtml(name: 'privacy' | 'terms'): string {
  const html = renderToStaticMarkup(<StaticRouter location={`/${name}`}>{name === 'privacy' ? <Privacy /> : <Terms />}</StaticRouter>)
  // The words only; the build step renders the site header and footer as nothing.
  const main = /<main[\s\S]*<\/main>/.exec(html)?.[0]
  if (!main) throw new Error(`static-text: no <main> in ${name}`)
  return `${main}<p><a href="/">Avasara home</a> · <a href="/privacy">Privacy Policy</a> · <a href="/terms">Terms of Use</a></p>`
}
