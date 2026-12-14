// Encryption for hosts' Google refresh tokens at rest: AES-GCM (authenticated), random 96-bit IV per value.
// The key is TOKEN_ENCRYPTION_KEY (32 random bytes, base64) in the function secrets; it never touches the database.
// Web Crypto only, so it runs in Deno and Vitest. https://developer.mozilla.org/docs/Web/API/SubtleCrypto/encrypt
const b64 = {
  enc: (u: Uint8Array) => btoa(String.fromCharCode(...u)),
  dec: (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)),
}

export async function importKey(base64Key: string): Promise<CryptoKey> {
  const raw = b64.dec(base64Key.trim())
  if (raw.length !== 32) throw new Error('TOKEN_ENCRYPTION_KEY must be 32 bytes (base64)')
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

/** base64(iv || ciphertext+tag) */
export async function encrypt(key: CryptoKey, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text)))
  const out = new Uint8Array(iv.length + ct.length); out.set(iv); out.set(ct, iv.length)
  return b64.enc(out)
}

/** Throws if the value was tampered with or encrypted with another key (GCM authentication). */
export async function decrypt(key: CryptoKey, value: string): Promise<string> {
  const all = b64.dec(value)
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, key, all.slice(12))
  return new TextDecoder().decode(pt)
}
