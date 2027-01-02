import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { LIMITS } from '@core/limits.ts'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { ENDPOINTS, ERRORS } from '@/lib/developer-docs'
import { useReplacesStatic } from '@/lib/static-page'

const REPO = 'https://github.com/ShuckZ77/Avasara'
const trim = (s: string | undefined) => s?.trim().replace(/\/+$/, '')
const SITE = trim(import.meta.env.VITE_SITE_URL) || 'https://bookavasara.pages.dev'
const API = `${trim(import.meta.env.VITE_SUPABASE_URL) || 'https://osltydpcgirnqtygvcxa.supabase.co'}/functions/v1/api/v1`

const SCRIPT = `<script async src="${SITE}/embed.js"></script>`
const INLINE = `<div data-avasara="your-name"></div>\n${SCRIPT}`
const POPUP = `<a href="${SITE}/u/your-name" data-avasara-popup="your-name">Book a time</a>\n${SCRIPT}`
const EVENT = `document.addEventListener('avasara:booked', (e) => {
  console.log(e.detail) // { meeting, start, end }, never guest details
})`
const ME = `curl "${API}/me" \\
  -H "Authorization: Bearer $AVASARA_KEY"`
const FREE = `curl "${API}/free-times?meeting=intro-call" \\
  -H "Authorization: Bearer $AVASARA_KEY"

{ "meeting": "intro-call", "minutes": 30, "time_zone": "Asia/Kolkata",
  "free": ["2027-01-04T04:30:00.000Z", "2027-01-04T05:00:00.000Z"] }`
const NODE = `const res = await fetch('${API}/bookings', {
  method: 'POST',
  headers: { Authorization: \`Bearer \${process.env.AVASARA_KEY}\` },
  body: JSON.stringify({
    meeting: 'intro-call',
    start: '2027-01-04T10:00:00+05:30',
    guest: { name: 'Ravi Kumar', email: 'ravi@example.com' },
  }),
})
const booking = await res.json()
if (!res.ok) throw new Error(booking.error.message)`
const PYTHON = `import os, requests

res = requests.post('${API}/bookings',
    headers={'Authorization': f"Bearer {os.environ['AVASARA_KEY']}"},
    json={'meeting': 'intro-call', 'start': '2027-01-04T10:00:00+05:30',
          'guest': {'name': 'Ravi Kumar', 'email': 'ravi@example.com'}})
print(res.json())`
const ERROR = `{ "error": { "code": "AVA-3001",
             "message": "Someone just took that time. Pick another.",
             "requestId": "..." } }`

const SECTIONS = [['embed', 'On a website'], ['start', 'API in 5 minutes'], ['calls', 'All calls'], ['errors', 'Errors and limits'], ['self-host', 'Run your own copy']]

/** Public developer guide: plain words first, copy-paste code second. Also served as ready HTML (static-text.ts). */
export function Developers() {
  useReplacesStatic()
  return (
    <div className="flex min-h-svh flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-[clamp(16px,4vw,32px)] py-10">
        <h1 className="text-[clamp(30px,6vw,44px)] leading-tight">Put booking in your own website or app</h1>
        <p className="mt-4 text-lede text-muted-foreground">Two ways. Paste two lines to show your booking page on any website, or use the API to read free times and make bookings from your own program. Both are free and follow the same rules as your link.</p>
        <nav aria-label="On this page" className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[15px]">
          {SECTIONS.map(([id, label]) => <Jump key={id} to={id}>{label}</Jump>)}
        </nav>
        <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-4 text-[16px] leading-relaxed [&_a]:underline [&_a]:underline-offset-2 [&_h2]:mt-8 [&_h2]:scroll-mt-6 [&_h2]:text-2xl [&_h3]:mt-3 [&_h3]:font-sans [&_h3]:text-[17px] [&_h3]:font-semibold">
          <h2 id="embed">On a website</h2>
          <p>Works anywhere you can paste code: WordPress, Wix, Webflow or plain HTML. Replace <C>your-name</C> with your link name. If you have an account, copy it ready-made from <Link to="/app/connect">Website and API</Link>.</p>
          <h3>Inside the page</h3>
          <Code>{INLINE}</Code>
          <h3>A button that opens a pop-up</h3>
          <Code>{POPUP}</Code>
          <p>Extras, on the same element: <C>data-meeting="intro-call"</C> opens one meeting, and <C>data-theme="dark"</C> suits dark websites.</p>
          <h3>Do something after a booking</h3>
          <Code>{EVENT}</Code>
          <p>If a meeting asks guests to sign in with Google, they book it in a new tab, and your website gets no message.</p>
          <p>If your website sends a Content-Security-Policy, allow <C>{SITE}</C> in <C>script-src</C> and <C>frame-src</C>.</p>

          <h2 id="start">API in 5 minutes</h2>
          <ol className="grid list-decimal gap-2 pl-5">
            <li>Sign in, open <Link to="/app/connect">Website and API</Link> and make a key.</li>
            <li>Keep the key on your server. It opens your bookings, so treat it like a password. Web pages can’t call the API, on purpose.</li>
            <li>Send it with every request:</li>
          </ol>
          <Code>{ME}</Code>
          <h3>Find a free time</h3>
          <Code>{FREE}</Code>
          <h3>Book it with Node.js</h3>
          <Code>{NODE}</Code>
          <h3>Book it with Python</h3>
          <Code>{PYTHON}</Code>
          <p>If your Google Calendar is connected, the event appears there and Google emails the guest, just like a normal booking. The answer also has <C>change_link</C>, the guest’s private link to move or cancel. It is shown only once, so pass it on.</p>

          <h2 id="calls">All calls</h2>
          <p>Base address: <C>{API}</C></p>
          <ul className="grid gap-2">
            {ENDPOINTS.map(([call, what, needs]) => (
              <li key={call} className="rounded-xl border border-line bg-surface px-4 py-3">
                <p className="font-mono text-[14px] font-semibold break-words">{call}</p>
                <p className="text-[14.5px] text-muted-foreground">{what} · {needs === 'Full' ? 'needs full access' : 'read only is enough'}</p>
              </li>
            ))}
          </ul>
          <ul className="grid list-disc gap-2 pl-5">
            <li>Times need a time zone: <C>2027-01-04T10:00:00+05:30</C> or <C>2027-01-04T04:30:00Z</C>. Answers are always in UTC.</li>
            <li>Lost the connection while booking? Send it again. The same time can’t be booked twice, so at worst you get <C>AVA-3001</C>. Then ask for <C>GET /bookings?from=</C> that start time: if the guest email matches, the first try worked. Its <C>change_link</C> came only in the lost answer, but if your Google Calendar is connected, the guest’s invite has it too.</li>
            <li>More than 100 bookings? When the answer has <C>"more": true</C>, ask again with <C>from</C> set to the last booking’s <C>start</C>. That booking comes again, so skip any <C>id</C> you already have.</li>
            <li>For tools and code generators: <a href={`${SITE}/openapi.json`}>openapi.json</a>.</li>
            <li>For faster answers, add the header <C>x-region: ap-northeast-1</C>. The API then runs next to its database.</li>
          </ul>

          <h2 id="errors">Errors and limits</h2>
          <Code>{ERROR}</Code>
          <ul className="grid gap-2">
            {ERRORS.map(([status, code, what]) => (
              <li key={code} className="border-b border-line pb-2 text-[14.5px]"><span className="font-mono font-semibold">{status} {code}</span><span className="block text-muted-foreground">{what}</span></li>
            ))}
          </ul>
          <ul className="grid list-disc gap-2 pl-5">
            <li>{LIMITS.api[0][0]} requests a minute and {LIMITS.api[1][0].toLocaleString('en')} a day for each key.</li>
            <li>One guest email can be booked {LIMITS.email[0][0]} times an hour and {LIMITS.email[1][0]} a day, across all hosts. This protects people from being flooded with invites.</li>
            <li>One booking can be moved {LIMITS.move[0][0]} times a day.</li>
          </ul>
          <h3>Not available yet</h3>
          <p>Webhooks (we tell your program about new bookings), team accounts and an MCP server for AI assistants. Until then, ask for <C>GET /bookings</C> every few minutes.</p>

          <h2 id="self-host">Run your own copy</h2>
          <p>Avasara is open source under the MIT licence, so you can host it yourself and change it. You need your own Supabase project and Google client. Start with the <a href={`${REPO}#readme`}>README</a>. Found a problem? <a href={`${REPO}/issues`}>Open an issue</a>, or report security problems <a href={`${REPO}/blob/main/SECURITY.md`}>privately</a>.</p>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}

/** Scrolls itself: on # links the address after '#' is the page, so a plain #section link would leave it. */
function Jump({ to, children }: { to: string; children: ReactNode }) {
  return <a href={`#${to}`} className="tap" onClick={(e) => { e.preventDefault(); document.getElementById(to)?.scrollIntoView({ behavior: 'smooth' }) }}>{children}</a>
}
const C = ({ children }: { children: ReactNode }) => <code className="rounded bg-action-tint/70 px-1 py-0.5 font-mono text-[0.88em] break-words">{children}</code>
const Code = ({ children }: { children: string }) => <pre tabIndex={0} className="overflow-x-auto rounded-xl border border-line bg-surface p-4 font-mono text-[13px] leading-relaxed"><code>{children}</code></pre>
