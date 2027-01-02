// Makes the key that lets Avasara send phone alerts (VAPID, https://www.rfc-editor.org/rfc/rfc8292). Run ONCE:
//   node scripts/make-push-key.mjs
// It copies nothing and saves nothing. Paste the line it prints into Supabase -> Edge Functions -> Secrets, name VAPID_KEY.
// Never commit it. A new key turns alerts off on every device until each host turns them on again.
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
const { x, y, d } = await crypto.subtle.exportKey('jwk', pair.privateKey)
console.log(JSON.stringify({ x, y, d }))
