// GitHub Pages becomes a forwarder to the main site (Cloudflare). Old links shared on WhatsApp keep working:
//   https://shuckz77.github.io/avasara/#/u/rishish          -> <SITE>/u/rishish
//   https://shuckz77.github.io/avasara/#/b/<id>/<token>     -> <SITE>/b/<id>#<token>   (token stays after the #)
//   https://shuckz77.github.io/avasara/#/demo/b/<id>/<tok>  -> <SITE>/demo/b/<id>#<tok>
//   any other #/path?query                                  -> <SITE>/path?query
//   /avasara/u/rishish (typed clean path; served as 404.html) -> <SITE>/u/rishish
// The repository has been called "Avasara" since 2 Jan 2027: GitHub Pages answers only /Avasara/, so links with /avasara/ no longer open.
// The mapping runs in the browser (the # part never reaches a server). Usage: SITE=https://x node scripts/make-forwarder.mjs <outDir>
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const site = (process.env.SITE ?? '').replace(/\/+$/, '')
if (!/^https:\/\/[a-z0-9.-]+$/.test(site)) throw new Error(`SITE must be an https origin, got "${site}"`)
const out = process.argv[2] ?? 'forwarder'
mkdirSync(out, { recursive: true })

const script = `(function () {
  var site = ${JSON.stringify(site)};
  var h = location.hash.replace(/^#/, '');
  var m = h.match(/^(\\/(?:demo\\/)?b\\/[0-9a-f-]{36})\\/([0-9a-f]{32})$/);
  var path = location.pathname.replace(/^\\/avasara/i, '').replace(/\\/index\\.html$/, '/');
  var target = m ? site + m[1] + '#' + m[2]
    : h ? site + (h.charAt(0) === '/' ? h : '/' + h)
    : site + (path || '/') + location.search;
  location.replace(target);
})();`

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Avasara has moved</title>
<link rel="canonical" href="${site}/">
<link rel="icon" type="image/png" href="${site}/brand/avasara-logo-48.png">
<script>${script}</script>
</head>
<body style="font-family: system-ui, sans-serif; background: #FFF8EE; color: #2A1A10; display: grid; place-items: center; min-height: 100vh; margin: 0;">
<p>Avasara has moved to <a href="${site}/" style="color: #6E1A2F">${site.replace('https://', '')}</a>.</p>
</body>
</html>
`
writeFileSync(join(out, 'index.html'), page)
writeFileSync(join(out, '404.html'), page)
console.log(`forwarder -> ${site} written to ${out}`)
