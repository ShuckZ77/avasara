// The docs can't drift: the guide, openapi.json and the real API must agree.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { STATUS } from './http.ts'
import { ROUTES } from './public-api.ts'
import { ENDPOINTS, ERRORS } from '../../../apps/web/src/lib/developer-docs.ts'

const spec = JSON.parse(readFileSync(join(process.cwd(), 'public/openapi.json'), 'utf8')) as {
  paths: Record<string, Record<string, object>>
  components: { schemas: Record<string, { properties: object }> }
}

describe('developer docs', () => {
  it('the guide and openapi.json list exactly the calls the API answers', () => {
    const inSpec = Object.entries(spec.paths).flatMap(([p, ops]) => Object.keys(ops).map((m) => `${m.toUpperCase()} ${p}`))
    expect(inSpec.sort()).toEqual([...ROUTES].sort())
    expect(ENDPOINTS.map(([c]) => c).sort()).toEqual([...ROUTES].sort())
    for (const [call, , needs] of ENDPOINTS) expect(needs, call).toBe(call.startsWith('POST') ? 'Full' : 'Read')
  })
  it('every reference inside openapi.json exists', () => {
    for (const [, name] of JSON.stringify(spec).matchAll(/"#\/components\/schemas\/(\w+)"/g)) expect(spec.components.schemas).toHaveProperty(name)
  })
  it('the statuses in the guide are the ones the server sends', () => {
    for (const [status, code] of ERRORS) expect(STATUS[code], code).toBe(status)
  })
  it('the booking fields in openapi.json are the ones the API returns', () => {
    // The API's own answer is checked field by field in public-api.test.ts.
    expect(Object.keys(spec.components.schemas.Booking.properties).sort()).toEqual(['created_at', 'end', 'guest', 'id', 'join_link', 'meeting', 'place', 'source', 'start', 'status', 'title'])
  })
})
