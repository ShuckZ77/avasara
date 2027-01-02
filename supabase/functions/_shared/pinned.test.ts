// The server functions get supabase-js from npm by version, outside the lockfile: both must name the same one.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

const read = (path: string) => readFileSync(join(import.meta.dirname, '../../..', path), 'utf8')

it('db.ts pins the supabase-js version of pnpm-lock.yaml', () => {
  const pinned = /npm:@supabase\/supabase-js@(\d+\.\d+\.\d+)'/.exec(read('supabase/functions/_shared/db.ts'))?.[1]
  expect(pinned).toBeDefined()
  expect(read('pnpm-lock.yaml')).toContain(`'@supabase/supabase-js@${pinned}':`)
})
