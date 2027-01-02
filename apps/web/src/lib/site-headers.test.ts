// @vitest-environment node
// _headers (static pages) and the booking-page function must send the same safety headers, and only the function its mark.
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import config from '../../vite.config'
import { SAFETY_HEADERS } from './site-headers.ts'

it('_headers carries the shared list, and not the mark the release check looks for', () => {
  const csp = (config.plugins as { name?: string }[]).flat().find((p) => p?.name === 'avasara-csp') as unknown as { configResolved(c: object): void; transformIndexHtml(h: string): string; closeBundle(): void }
  const outDir = mkdtempSync(join(tmpdir(), 'avasara-'))
  csp.configResolved({ env: { VITE_ROUTER: 'path' }, root: outDir, build: { outDir: '.' } })
  csp.transformIndexHtml('<meta charset="UTF-8" />')
  csp.closeBundle()
  const headers = readFileSync(join(outDir, '_headers'), 'utf8')
  for (const [k, v] of Object.entries(SAFETY_HEADERS)) expect(headers).toContain(`\n  ${k}: ${v}\n`)
  expect(headers.toLowerCase()).not.toContain('x-avasara-page')
})
