import { NextResponse, type NextRequest } from 'next/server'

/* Keeps the admin private. The admin panel and the content API only answer on the admin hostname
   (protected by Cloudflare Access) and on this computer itself. On every other hostname, including
   anitasbeautystudio.in, they return 404, and the only API calls allowed are reading photos and
   sending a booking or message. */

const hostsFrom = (list: string | undefined, fallback: string[]) => {
  const hosts = (list || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      try {
        return new URL(s.includes('://') ? s : `http://${s}`).hostname.toLowerCase()
      } catch {
        return ''
      }
    })
    .filter(Boolean)
  return hosts.length ? hosts : fallback
}

const ADMIN_HOSTS = new Set(hostsFrom(process.env.ADMIN_ORIGINS, ['admin.anitasbeautystudio.in', 'localhost', '127.0.0.1']))
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

/** Cloudflare adds cf-connecting-ip to every request it forwards. The server only listens on
    127.0.0.1, so a request without it really comes from this computer. */
const isAdminRequest = (req: NextRequest, host: string) => {
  const viaCloudflare = req.headers.has('cf-connecting-ip') || req.headers.has('cf-ray')
  if (LOCAL_HOSTS.has(host)) return !viaCloudflare
  return ADMIN_HOSTS.has(host) && viaCloudflare
}

const PUBLIC_API: { methods: string[]; path: RegExp }[] = [
  { methods: ['GET', 'HEAD'], path: /^\/api\/media\/file\/[^/]+$/ },
  { methods: ['POST'], path: /^\/api\/bookings\/(submit|message)$/ },
]

const notFound = () => new NextResponse('Not found', { status: 404, headers: { 'Content-Type': 'text/plain' } })

export function proxy(req: NextRequest) {
  const host = (req.headers.get('host') || '').replace(/:\d+$/, '').toLowerCase()
  const { pathname } = req.nextUrl

  if (!isAdminRequest(req, host)) {
    if (pathname === '/admin' || pathname.startsWith('/admin/')) return notFound()
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      const allowed = PUBLIC_API.some((r) => r.methods.includes(req.method) && r.path.test(pathname))
      if (!allowed) return notFound()
    }
    return NextResponse.next()
  }

  // Admin hostname: keep it out of search engines.
  const res = NextResponse.next()
  res.headers.set('X-Robots-Tag', 'noindex, nofollow')
  return res
}

export const config = {
  matcher: ['/admin', '/admin/:path*', '/api', '/api/:path*'],
}
