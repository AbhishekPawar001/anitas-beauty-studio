import crypto from 'node:crypto'
import { Secret, TOTP } from 'otpauth'

/* 2-step login for the admin when it is used from outside the studio laptop.

   After the normal password login, Payload sets the "payload-token" cookie (a JWT that carries the
   user id and a session id, "sid"). Remote requests that carry it are only let through (src/proxy.ts)
   when they also carry the "abs-2step" cookie, which /two-step/verify issues after a correct
   6-digit authenticator code. That cookie is an HMAC over user id + session id + expiry, so it is
   useless for any other login session and can't be forged without PAYLOAD_SECRET.

   Authenticator secrets are stored AES-256-GCM encrypted, in fields hidden from every API. */

export const TOKEN_COOKIE = 'payload-token'
export const TFA_COOKIE = 'abs-2step'
export const ISSUER = "Anita's admin"

const appSecret = () => {
  const s = process.env.PAYLOAD_SECRET
  if (!s || s.length < 32) throw new Error('PAYLOAD_SECRET missing')
  return s
}
const key = (purpose: string) => crypto.createHash('sha256').update(`${appSecret()}:${purpose}`).digest()
const b64u = (b: Buffer) => b.toString('base64url')

/* ---------- Secret storage ---------- */

export function sealSecret(base32: string): string {
  const iv = crypto.randomBytes(12)
  const c = crypto.createCipheriv('aes-256-gcm', key('totp-secret'), iv)
  const ct = Buffer.concat([c.update(base32, 'utf8'), c.final()])
  return ['v1', b64u(iv), b64u(c.getAuthTag()), b64u(ct)].join('.')
}

export function openSecret(sealed: string | null | undefined): string | null {
  if (!sealed) return null
  const [v, iv, tag, ct] = sealed.split('.')
  if (v !== 'v1' || !iv || !tag || !ct) return null
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', key('totp-secret'), Buffer.from(iv, 'base64url'))
    d.setAuthTag(Buffer.from(tag, 'base64url'))
    return Buffer.concat([d.update(Buffer.from(ct, 'base64url')), d.final()]).toString('utf8')
  } catch {
    return null
  }
}

/** Key for the in-memory lockout and replay records. Includes the creation time because SQLite can
    reuse the id of a deleted user. */
export const userKey = (user: { id: string | number; createdAt?: string | null }) => `users:${user.id}:${user.createdAt ?? ''}`

/* ---------- Authenticator codes ---------- */

export const newSecretBase32 = () => new Secret({ size: 20 }).base32

export const totpFor = (label: string, base32: string) =>
  new TOTP({ issuer: ISSUER, label, algorithm: 'SHA1', digits: 6, period: 30, secret: Secret.fromBase32(base32) })

const lastStep = new Map<string, number>()

/** True when `code` is the current code (or the one just before/after, for clock drift).
    A code that was already used for this user is rejected (no replays). */
export function checkCode(userKey: string, base32: string, code: string, now = Date.now()): boolean {
  const clean = String(code ?? '').replace(/\s+/g, '')
  if (!/^\d{6}$/.test(clean)) return false
  const delta = totpFor('x', base32).validate({ token: clean, window: 1, timestamp: now })
  if (delta === null) return false
  const step = Math.floor(now / 30000) + delta
  if ((lastStep.get(userKey) ?? -1) >= step) return false
  lastStep.set(userKey, step)
  return true
}

/* ---------- Wrong-code lockout (per user, in memory) ---------- */

const MAX_FAILS = 5
const LOCK_MS = 15 * 60 * 1000
const fails = new Map<string, { n: number; until: number }>()

export const isLockedOut = (userKey: string, now = Date.now()) => (fails.get(userKey)?.until ?? 0) > now

/** Records a wrong code; returns true when the user is now locked out. */
export function recordFail(userKey: string, now = Date.now()): boolean {
  const f = fails.get(userKey)
  const n = (f && f.until <= now && f.n >= MAX_FAILS ? 0 : (f?.n ?? 0)) + 1
  const locked = n >= MAX_FAILS
  fails.set(userKey, { n, until: locked ? now + LOCK_MS : 0 })
  return locked
}

export const clearFails = (userKey: string) => fails.delete(userKey)

/* ---------- Session binding ---------- */

/** Reads the claims of Payload's login token WITHOUT checking its signature. Only used to bind the
    2-step cookie to a session; Payload itself still verifies the token on every request. */
export function tokenClaims(token: string | null | undefined): { id: string; sid: string; exp: number } | null {
  if (!token) return null
  const part = token.split('.')[1]
  if (!part) return null
  try {
    const c = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'))
    if (c?.id == null || typeof c.exp !== 'number') return null
    return { id: String(c.id), sid: String(c.sid ?? ''), exp: c.exp }
  } catch {
    return null
  }
}

const mac = (id: string, sid: string, exp: number) =>
  crypto.createHmac('sha256', key('2step-cookie')).update(`${id}|${sid}|${exp}`).digest('base64url')

/** A correct code is good for this login session for 12 hours (Payload keeps the session id when it
    refreshes the token, so the 2-step cookie survives token refreshes). */
export const TFA_HOURS = 12

export function signTfa(token: string, now = Date.now()): { value: string; expires: Date } | null {
  const c = tokenClaims(token)
  if (!c?.sid) return null
  const exp = Math.floor(now / 1000) + TFA_HOURS * 3600
  return { value: `${exp}.${mac(c.id, c.sid, exp)}`, expires: new Date(exp * 1000) }
}

export function tfaValid(tfa: string | null | undefined, token: string | null | undefined, now = Date.now()): boolean {
  const c = tokenClaims(token)
  if (!c?.sid || !tfa) return false
  const [expStr, sig] = tfa.split('.')
  const exp = Number(expStr)
  if (!sig || !Number.isFinite(exp) || exp * 1000 <= now) return false
  const want = Buffer.from(mac(c.id, c.sid, exp))
  const got = Buffer.from(sig)
  return want.length === got.length && crypto.timingSafeEqual(want, got)
}

/* ---------- Where a request comes from ---------- */

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

export const hostOf = (headers: Headers) => (headers.get('host') || '').replace(/:\d+$/, '').toLowerCase()

/** Cloudflare adds cf-connecting-ip / cf-ray to every request it forwards. The server only listens on
    127.0.0.1, so a request without them really comes from this computer. */
export const viaCloudflare = (headers: Headers) => headers.has('cf-connecting-ip') || headers.has('cf-ray')

export const isLocalRequest = (headers: Headers) => LOCAL_HOSTS.has(hostOf(headers)) && !viaCloudflare(headers)

/** Rejects cross-site form posts (a browser always sends Origin on POST). */
export function sameOrigin(headers: Headers): boolean {
  const origin = headers.get('origin')
  if (!origin) return true
  try {
    return new URL(origin).host.toLowerCase() === (headers.get('host') || '').toLowerCase()
  } catch {
    return false
  }
}
