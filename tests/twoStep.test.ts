import { beforeAll, describe, expect, it } from 'vitest'

beforeAll(() => {
  process.env.PAYLOAD_SECRET = 'test-secret-0123456789abcdef0123456789abcdef'
})

const load = () => import('../src/lib/twoStep')
const fakeJwt = (claims: object) =>
  ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify(claims)).toString('base64url'), 'sig'].join('.')

describe('2-step login helpers', () => {
  it('encrypts and decrypts secrets, and rejects tampering', async () => {
    const t = await load()
    const s = t.newSecretBase32()
    const sealed = t.sealSecret(s)
    expect(sealed).not.toContain(s)
    expect(t.openSecret(sealed)).toBe(s)
    const parts = sealed.split('.')
    parts[3] = parts[3].slice(0, -2) + (parts[3].endsWith('A') ? 'BB' : 'AA')
    expect(t.openSecret(parts.join('.'))).toBeNull()
    expect(t.openSecret(null)).toBeNull()
  })

  it('accepts the current code once, rejects wrong and replayed codes', async () => {
    const t = await load()
    const s = t.newSecretBase32()
    const now = Date.now()
    const code = t.totpFor('a@b.c', s).generate({ timestamp: now })
    expect(t.checkCode('u1', s, '000000' === code ? '111111' : '000000', now)).toBe(false)
    expect(t.checkCode('u1', s, code, now)).toBe(true)
    expect(t.checkCode('u1', s, code, now)).toBe(false) // replay
    expect(t.checkCode('u2', s, 'abc', now)).toBe(false)
    const later = now + 30_000
    expect(t.checkCode('u1', s, t.totpFor('a@b.c', s).generate({ timestamp: later }), later)).toBe(true)
  })

  it('binds the 2-step cookie to the user and login session', async () => {
    const t = await load()
    const now = Date.now()
    const token = fakeJwt({ id: 1, sid: 'abc', exp: Math.floor(now / 1000) + 3600 })
    const signed = t.signTfa(token, now)!
    expect(t.tfaValid(signed.value, token, now)).toBe(true)
    // token refreshed: same session, new expiry -> still valid
    expect(t.tfaValid(signed.value, fakeJwt({ id: 1, sid: 'abc', exp: Math.floor(now / 1000) + 9999 }), now)).toBe(true)
    expect(t.tfaValid(signed.value, fakeJwt({ id: 1, sid: 'other', exp: 9e9 }), now)).toBe(false)
    expect(t.tfaValid(signed.value, fakeJwt({ id: 2, sid: 'abc', exp: 9e9 }), now)).toBe(false)
    expect(t.tfaValid(signed.value, token, now + (t.TFA_HOURS * 3600 + 1) * 1000)).toBe(false)
    const [exp, sig] = signed.value.split('.')
    expect(t.tfaValid(`${Number(exp) + 3600}.${sig}`, token, now)).toBe(false)
    expect(t.signTfa(fakeJwt({ id: 1, exp: 9e9 }))).toBeNull() // no session id
  })

  it('locks out after 5 wrong codes for 15 minutes', async () => {
    const t = await load()
    const now = Date.now()
    for (let i = 0; i < 4; i++) expect(t.recordFail('u9', now)).toBe(false)
    expect(t.recordFail('u9', now)).toBe(true)
    expect(t.isLockedOut('u9', now + 60_000)).toBe(true)
    expect(t.isLockedOut('u9', now + 16 * 60_000)).toBe(false)
  })

  it('tells local requests from Cloudflare ones', async () => {
    const t = await load()
    expect(t.isLocalRequest(new Headers({ host: 'localhost:8096' }))).toBe(true)
    expect(t.isLocalRequest(new Headers({ host: 'localhost:8096', 'cf-connecting-ip': '1.2.3.4' }))).toBe(false)
    expect(t.isLocalRequest(new Headers({ host: 'admin.anitasbeautystudio.in' }))).toBe(false)
    expect(t.sameOrigin(new Headers({ host: 'localhost:8096', origin: 'http://localhost:8096' }))).toBe(true)
    expect(t.sameOrigin(new Headers({ host: 'localhost:8096', origin: 'https://evil.example' }))).toBe(false)
  })
})
