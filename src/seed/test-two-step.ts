/* End-to-end check of the remote admin login (password + phone code) against a running server.
   Creates a temporary admin user with a known authenticator secret, plays the flow as if through
   Cloudflare on admin.anitasbeautystudio.in, then deletes the user.
   Run: TEST_BASE=http://127.0.0.1:8097 npm run payload -- run src/seed/test-two-step.ts */
import config from '@payload-config'
import crypto from 'crypto'
import http from 'http'
import { getPayload } from 'payload'
import { newSecretBase32, sealSecret, totpFor } from '../lib/twoStep'

const BASE = process.env.TEST_BASE || 'http://127.0.0.1:8097'
// Browsers send Sec-Fetch-Site on every request; Payload needs it (or Origin) to accept the login cookie.
const REMOTE = { Host: 'admin.anitasbeautystudio.in', 'cf-connecting-ip': '203.0.113.7', 'cf-ray': 'test', 'Sec-Fetch-Site': 'same-origin' }
const PUBLIC = { Host: 'anitasbeautystudio.in', 'cf-connecting-ip': '203.0.113.7', 'cf-ray': 'test' }

const payload = await getPayload({ config })
const email = `two-step-test-${Date.now()}@example.invalid`
const password = crypto.randomBytes(18).toString('base64url')
const secret = newSecretBase32()
const results: [string, boolean, string][] = []
const check = (name: string, ok: boolean, detail = '') => results.push([name, ok, detail])

/* fetch() ignores a custom Host header (it is a forbidden header), so use node:http and wrap the
   result in a Response. Redirects are never followed. */
type Init = { method?: string; body?: string | URLSearchParams; headers?: Record<string, string>; redirect?: string }
function fetch(url: string, init: Init = {}): Promise<Response> {
  const u = new URL(url)
  const body = init.body == null ? undefined : String(init.body)
  return new Promise((resolve, reject) => {
    const r = http.request(
      { host: u.hostname, port: u.port, path: u.pathname + u.search, method: init.method ?? 'GET', headers: init.headers },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          const headers = new Headers()
          for (const [k, v] of Object.entries(res.headers)) for (const one of [v].flat()) if (one != null) headers.append(k, String(one))
          const status = res.statusCode ?? 0
          resolve(new Response([204, 304].includes(status) ? null : Buffer.concat(chunks), { status, headers }))
        })
      },
    )
    r.on('error', reject)
    if (body) r.write(body)
    r.end()
  })
}

const jar = new Map<string, string>()
const cookieHeader = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ')
const keep = (res: Response) => {
  for (const c of res.headers.getSetCookie()) {
    const [pair] = c.split(';')
    const i = pair.indexOf('=')
    const name = pair.slice(0, i)
    const value = pair.slice(i + 1)
    if (!value || /expires=Thu, 01 Jan 1970/i.test(c)) jar.delete(name)
    else jar.set(name, value)
  }
  return res
}
const req = (path: string, init: Init & { hdrs?: Record<string, string> } = {}) =>
  fetch(BASE + path, {
    redirect: 'manual',
    ...init,
    headers: { ...REMOTE, ...(jar.size ? { Cookie: cookieHeader() } : {}), ...(init.hdrs ?? {}) },
  }).then(keep)
const form = (data: Record<string, string>) => ({
  method: 'POST',
  body: new URLSearchParams(data),
  hdrs: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: 'https://admin.anitasbeautystudio.in' },
})
const codeAt = (ms: number) => totpFor(email, secret).generate({ timestamp: ms })

// Codes change every 30 s and each may be used once per user. SQLite reuses the deleted test user's
// id, so start in a fresh 30-second window to avoid colliding with a previous run's code.
await new Promise((r) => setTimeout(r, 30_000 - (Date.now() % 30_000) + 500))

const user = await payload.create({
  collection: 'users',
  data: { email, password, name: 'Two-step test', role: 'subadmin', twoStepEnabled: true, twoStepSecret: sealSecret(secret) } as any,
  overrideAccess: true,
})

try {
  let r = await req('/api/users/login', { method: 'POST', body: JSON.stringify({ email, password }), hdrs: { 'Content-Type': 'application/json' } })
  check('password login works through Cloudflare', r.status === 200 && jar.has('payload-token'), String(r.status))

  r = await req('/admin')
  check(
    'admin page without code -> sent to /two-step',
    r.status === 307 && r.headers.get('location') === 'https://admin.anitasbeautystudio.in/two-step',
    `${r.status} ${r.headers.get('location')}`,
  )
  r = await req('/api/users/me')
  check('API without code -> 401', r.status === 401, String(r.status))
  r = await req('/api/pages?limit=1&draft=true')
  check('drafts API without code -> 401', r.status === 401, String(r.status))
  r = await req('/admin/collections/pages', { method: 'POST', body: '[]', hdrs: { 'Content-Type': 'text/plain;charset=UTF-8', 'Next-Action': 'x' } })
  check('admin server actions without code -> 401', r.status === 401, String(r.status))

  r = await req('/two-step')
  check('code page shows', r.status === 200 && (await r.text()).includes('Enter your 6-digit code'), String(r.status))

  r = await req('/two-step/verify', form({ code: codeAt(Date.now()) === '123456' ? '654321' : '123456' }))
  check('wrong code rejected', r.status === 303 && r.headers.get('location') === '/two-step?e=wrong', `${r.status} ${r.headers.get('location')}`)

  r = await req('/two-step/verify', { ...form({ code: codeAt(Date.now()) }), hdrs: { ...form({}).hdrs, Origin: 'https://evil.example' } })
  check('cross-site post rejected', r.status === 403, String(r.status))

  const good = codeAt(Date.now())
  r = await req('/two-step/verify', form({ code: good }))
  check('right code accepted', r.status === 303 && r.headers.get('location') === '/admin' && jar.has('abs-2step'), `${r.status} ${r.headers.get('location')}`)

  r = await req('/api/users/me')
  const me: any = r.status === 200 ? await r.json() : null
  check('API works after code', me?.user?.email === email, String(r.status))
  check('secret never sent to the browser', me && !JSON.stringify(me).includes('twoStepSecret') && !JSON.stringify(me).includes(secret), '')
  r = await req('/admin')
  check('admin page works after code', r.status === 200, String(r.status))

  const token = jar.get('payload-token')!
  r = await fetch(BASE + '/api/users/me', { headers: { ...REMOTE, Authorization: `JWT ${token}` } })
  check('token in Authorization header (no cookie) -> 401', r.status === 401, String(r.status))

  // Another login session can't reuse this 2-step cookie.
  const tfa = jar.get('abs-2step')!
  jar.clear()
  r = await req('/api/users/login', { method: 'POST', body: JSON.stringify({ email, password }), hdrs: { 'Content-Type': 'application/json' } })
  jar.set('abs-2step', tfa)
  r = await req('/api/users/me')
  check('2-step cookie from another session -> 401', r.status === 401, String(r.status))

  r = await req('/two-step/verify', form({ code: good }))
  check('used code rejected (replay)', r.headers.get('location') === '/two-step?e=wrong', String(r.headers.get('location')))

  for (const [path, method] of [
    ['/two-step/setup', 'GET'],
    ['/admin/create-first-user', 'GET'],
    ['/api/users/forgot-password', 'POST'],
    ['/api/users/first-register', 'POST'],
  ] as const) {
    r = await req(path, { method })
    check(`${method} ${path} on admin host -> 404`, r.status === 404, String(r.status))
  }

  for (const path of ['/admin', '/two-step', '/api/users/me']) {
    r = await fetch(BASE + path, { redirect: 'manual', headers: { ...PUBLIC, Cookie: cookieHeader() } })
    check(`${path} on public host -> 404`, r.status === 404, String(r.status))
  }

  // Whether the server-side session survives sign-out is checked from this laptop (no code needed there).
  const local = { Host: '127.0.0.1:8097', 'Sec-Fetch-Site': 'same-origin' }
  const tokenB = jar.get('payload-token')!
  const meLocal = async (t: string) =>
    ((await (await fetch(BASE + '/api/users/me', { headers: { ...local, Cookie: `payload-token=${t}` } })).json()) as any)?.user?.email
  check('session works before sign out', (await meLocal(tokenB)) === email)
  r = await req('/two-step/logout')
  check('sign out clears login', r.status === 303 && !jar.has('payload-token'), `${r.status} ${[...jar.keys()]}`)
  const after = await meLocal(tokenB)
  check('copied token is dead after sign out', !after, String(after))

  r = await fetch(BASE + '/two-step/setup', { headers: { Host: 'localhost:8097' } })
  check('setup page works on this laptop', r.status === 200 && (await r.text()).includes('First sign in'), String(r.status))
} finally {
  await payload.delete({ collection: 'users', id: user.id, overrideAccess: true })
}

const failed = results.filter((r) => !r[1])
for (const [name, ok, detail] of results) console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  (${detail})`}`)
console.log(failed.length ? `${failed.length} FAILED` : `ALL ${results.length} PASSED (test user deleted)`)
process.exit(failed.length ? 1 : 0)
