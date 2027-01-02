// HTTP wrapper for the guest functions: CORS, POST only, small JSON bodies, AVA error codes -> HTTP status,
// one JSON log line per request with a requestId and NO personal data (AGENTS.md rule 9).
// Web APIs only (Request/Response), so it is tested in Vitest and runs unchanged in Deno.
// https://supabase.com/docs/guides/functions/cors
import { AvasaraError } from './core/model.ts'

/** Sites allowed to call from a browser. (CORS is not access control: anyone can call the API directly;
 *  every rule is enforced in the handlers and the database.) */
export const ALLOWED_ORIGINS = [
  'https://shuckz77.github.io',
  'http://127.0.0.1:5173', 'http://localhost:5173', // dev server
  'http://127.0.0.1:4173', 'http://127.0.0.1:4174', // preview / end-to-end
  'https://bookavasara.pages.dev', // Cloudflare (clean links). Add https://avasara.app only once the domain is ours.
]
/** Cloudflare preview deploys of OUR project: https://<hash>.bookavasara.pages.dev */
const PREVIEW_ORIGIN = /^https:\/\/[a-z0-9-]+\.bookavasara\.pages\.dev$/
export const originAllowed = (o: string) => ALLOWED_ORIGINS.includes(o) || PREVIEW_ORIGIN.test(o)
const MAX_BODY = 16 * 1024 // five long answers in any script fit

export const STATUS: Record<string, number> = {
  'AVA-2005': 400,
  'AVA-1001': 401, 'AVA-1002': 409, 'AVA-1004': 409, 'AVA-1007': 409, 'AVA-1008': 409, 'AVA-1009': 409, 'AVA-1010': 409,
  'AVA-2001': 404, 'AVA-2002': 404, 'AVA-2007': 404, 'AVA-2008': 409, 'AVA-2009': 503, 'AVA-4002': 503, 'AVA-3006': 404,
  'AVA-6001': 401, 'AVA-6002': 403, 'AVA-6003': 404,
  'AVA-3004': 429, 'AVA-3008': 403,
  'AVA-3001': 409, 'AVA-3005': 409, 'AVA-3007': 409, 'AVA-3009': 409, 'AVA-3010': 409, 'AVA-3011': 409, 'AVA-3012': 409, 'AVA-3013': 403,
}

type Log = (line: Record<string, unknown>) => void
const defaultLog: Log = (line) => console.log(JSON.stringify(line))

export function jsonEndpoint(name: string, handler: (body: unknown, req: Request) => Promise<unknown>, log: Log = defaultLog) {
  return async (req: Request): Promise<Response> => {
    const t0 = Date.now()
    const requestId = crypto.randomUUID()
    const origin = req.headers.get('Origin') ?? ''
    const headers: Record<string, string> = {
      'Access-Control-Allow-Origin': originAllowed(origin) ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Headers': 'apikey, authorization, content-type, x-client-info',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
      'Cache-Control': 'no-store',
      'Content-Type': 'application/json',
      'X-Request-Id': requestId,
    }
    const reply = (status: number, body: unknown, code = 'ok') => {
      log({ fn: name, requestId, status, code, ms: Date.now() - t0 })
      return new Response(body === null ? null : JSON.stringify(body), { status, headers })
    }
    const error = (status: number, code: string, message: string) => reply(status, { error: { code, message, requestId } }, code)

    if (req.method === 'OPTIONS') return reply(204, null, 'preflight')
    if (req.method !== 'POST') return error(405, 'AVA-2005', 'Use POST.')
    let body: unknown
    try {
      const text = await req.text()
      if (text.length > MAX_BODY) return error(413, 'AVA-2005', 'Request too large.')
      body = JSON.parse(text)
    } catch {
      return error(400, 'AVA-2005', 'Check the details and try again.')
    }
    try {
      return reply(200, await handler(body, req))
    } catch (e) {
      if (e instanceof AvasaraError) return error(STATUS[e.code] ?? 500, e.code, e.message)
      // Unexpected: log the kind of error only (messages can contain data), answer generically.
      log({ fn: name, requestId, unexpected: e instanceof Error ? e.name : typeof e, dbCode: (e as { code?: string })?.code })
      return error(500, 'AVA-9001', 'Something went wrong. Try again.')
    }
  }
}
