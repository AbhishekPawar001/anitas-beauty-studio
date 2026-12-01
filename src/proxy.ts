import { NextResponse, type NextRequest } from 'next/server'
import { hostOf, isLocalRequest, TFA_COOKIE, tfaValid, TOKEN_COOKIE, viaCloudflare } from './lib/twoStep'

/* Who may reach the admin.

   - This laptop (http://localhost:8096): everything, including 2-step setup.
   - admin.anitasbeautystudio.in through Cloudflare: the admin login page. Once signed in, every admin
     page and API call also needs the 2-step cookie from /two-step/verify (password + phone code).
     Password-reset, first-user and setup pages don't exist there.
   - Every other hostname (anitasbeautystudio.in, www): no admin and no previews at all (404). The
     only API calls allowed are reading photos and logo files, and sending a booking or message. */

const ADMIN_HOSTS = new Set(
  (process.env.ADMIN_ORIGINS || 'https://admin.anitasbeautystudio.in')
    .split(',')
    .map((s) => {
      try {
        return new URL(s.trim()).hostname.toLowerCase()
      } catch {
        return ''
      }
    })
    .filter((h) => h && h !== 'localhost' && h !== '127.0.0.1'),
)

const PUBLIC_API: { methods: string[]; path: RegExp }[] = [
  { methods: ['GET'], path: /^\/api\/media\/file\/[^/]+$/ },
  { methods: ['GET'], path: /^\/api\/brand-files\/file\/[^/]+$/ },
  { methods: ['POST'], path: /^\/api\/bookings\/(submit|message)$/ },
]

const REMOTE_BLOCKED =
  /^\/(?:admin\/(?:create-first-user|forgot|reset)(?:\/|$)|api\/users\/(?:first-register|forgot-password|reset-password|unlock)(?:\/|$)|two-step\/setup(?:\/|$))/

// Signing in and out never needs the phone code.
const NO_CODE_NEEDED: { methods: string[]; path: RegExp }[] = [{ methods: ['POST'], path: /^\/api\/users\/(login|logout)$/ }]

const startsWith = (p: string, base: string) => p === base || p.startsWith(base + '/')
const notFound = () => new NextResponse('Not found', { status: 404, headers: { 'Content-Type': 'text/plain' } })

export function proxy(req: NextRequest) {
  const h = req.headers
  const { pathname } = req.nextUrl
  const isAdmin = startsWith(pathname, '/admin')
  const isApi = startsWith(pathname, '/api')
  const isTwoStep = startsWith(pathname, '/two-step')
  const isPreview = startsWith(pathname, '/preview')

  if (isLocalRequest(h)) return NextResponse.next()

  const remoteAdmin = ADMIN_HOSTS.has(hostOf(h)) && viaCloudflare(h)
  if (!remoteAdmin) {
    if (isAdmin || isTwoStep || isPreview) return notFound()
    if (isApi && !PUBLIC_API.some((r) => r.methods.includes(req.method) && r.path.test(pathname))) return notFound()
    return NextResponse.next()
  }

  if (REMOTE_BLOCKED.test(pathname)) return notFound()

  const token = req.cookies.get(TOKEN_COOKIE)?.value
  const authHeader = h.get('authorization')
  const exempt = isTwoStep || NO_CODE_NEEDED.some((r) => r.methods.includes(req.method) && r.path.test(pathname))
  if ((token || authHeader) && !exempt && (authHeader || !tfaValid(req.cookies.get(TFA_COOKIE)?.value, token))) {
    // Admin-host requests always reach us over HTTPS through Cloudflare.
    if ((isAdmin || isPreview) && req.method === 'GET') return NextResponse.redirect(`https://${hostOf(h)}/two-step`, 307)
    return NextResponse.json({ errors: [{ message: '2-step verification required' }] }, { status: 401 })
  }

  const res = NextResponse.next()
  res.headers.set('X-Robots-Tag', 'noindex, nofollow')
  return res
}

export const config = {
  // Every request except build assets and static files, so the admin hostname's copy of the website
  // also gets "noindex" (search engines should only list anitasbeautystudio.in).
  matcher: ['/((?!_next/static|_next/image|assets/|favicon.ico).*)'],
}
