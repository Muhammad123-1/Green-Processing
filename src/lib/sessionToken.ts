/**
 * Signed session tokens (HMAC-SHA256) for the `gp_session` cookie.
 *
 * Format: base64url(JSON payload) + "." + base64url(HMAC-SHA256(secret, payloadPart))
 * Uses only Web Crypto + TextEncoder so it runs both in the Edge middleware and in Node route handlers.
 *
 * Previously the cookie was plain base64 JSON, so anyone could forge `{"role":"DIRECTOR"}`.
 */

export const SESSION_COOKIE_NAME = 'gp_session'
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7 // 1 week

export interface SessionPayload {
  id: number
  role: string
  name: string
  supplierId?: number | null
}

interface SignedPayload extends SessionPayload {
  /** issued-at, seconds since epoch */
  iat: number
  /** expiry, seconds since epoch */
  exp: number
}

const encoder = new TextEncoder()
const decoder = new TextDecoder()

function getSecret(): string | null {
  const secret = process.env.SESSION_SECRET || process.env.NEXTAUTH_SECRET || ''
  // Fail closed: without a strong secret no session can be issued or accepted
  return secret.length >= 16 ? secret : null
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(input: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]*$/.test(input)) return null
  try {
    const b64 = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4)
    const binary = atob(b64)
    const bytes = new Uint8Array(new ArrayBuffer(binary.length))
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    return bytes
  } catch {
    return null
  }
}

async function hmacKey(secret: string, usage: 'sign' | 'verify') {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [usage])
}

export async function createSessionToken(payload: SessionPayload, nowMs = Date.now()): Promise<string> {
  const secret = getSecret()
  if (!secret) throw new Error('SESSION_SECRET_NOT_CONFIGURED')
  const iat = Math.floor(nowMs / 1000)
  const body: SignedPayload = {
    id: payload.id,
    role: payload.role,
    name: payload.name,
    supplierId: payload.supplierId ?? null,
    iat,
    exp: iat + SESSION_MAX_AGE_SECONDS,
  }
  const payloadPart = toBase64Url(encoder.encode(JSON.stringify(body)))
  const key = await hmacKey(secret, 'sign')
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(payloadPart)))
  return `${payloadPart}.${toBase64Url(sig)}`
}

/** Returns the session only if the signature is valid and the token has not expired; otherwise null. */
export async function verifySessionToken(token: string | null | undefined, nowMs = Date.now()): Promise<SessionPayload | null> {
  if (!token) return null
  const secret = getSecret()
  if (!secret) return null

  const parts = token.split('.')
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null
  const [payloadPart, sigPart] = parts
  const sigBytes = fromBase64Url(sigPart)
  if (!sigBytes) return null

  try {
    const key = await hmacKey(secret, 'verify')
    // crypto.subtle.verify is constant-time
    const ok = await crypto.subtle.verify('HMAC', key, sigBytes, encoder.encode(payloadPart))
    if (!ok) return null

    const payloadBytes = fromBase64Url(payloadPart)
    if (!payloadBytes) return null
    const data = JSON.parse(decoder.decode(payloadBytes)) as Partial<SignedPayload>
    if (typeof data.exp !== 'number' || data.exp * 1000 <= nowMs) return null
    if (typeof data.id !== 'number' || typeof data.role !== 'string' || !data.role) return null

    return {
      id: data.id,
      role: data.role,
      name: typeof data.name === 'string' ? data.name : '',
      supplierId: data.supplierId ?? null,
    }
  } catch {
    return null
  }
}
