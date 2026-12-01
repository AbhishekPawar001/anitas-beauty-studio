import { createHmac, timingSafeEqual } from 'crypto'
import { revalidatePath, revalidateTag } from 'next/cache'
import type { Endpoint, PayloadRequest, RequestContext } from 'payload'
import { isLocalRequest } from '../lib/twoStep'

/* Every public page reads its content through the "cms" cache tag. After any change, expire it so the
   next visitor gets fresh pages.

   Next.js can only expire its cache while it is handling a web request. Changes made in the admin
   are. Scheduled publishing isn't: it runs in the background once a minute (payload.config.ts, jobs),
   where expiring the cache directly does nothing. Those changes (and scripts run from the command
   line) ask the running website to do it instead, through POST /api/refresh-website below, which
   only answers this PC and needs a key derived from PAYLOAD_SECRET. */

const INTERNAL_URL = () => (process.env.INTERNAL_URL || 'http://127.0.0.1:8096').replace(/\/$/, '')
const refreshKey = () => createHmac('sha256', process.env.PAYLOAD_SECRET || '').update('refresh-website').digest('hex')

function expireCache() {
  revalidateTag('cms', { expire: 0 })
  revalidatePath('/', 'layout')
}

async function askWebsiteToRefresh(req: PayloadRequest) {
  try {
    const res = await fetch(`${INTERNAL_URL()}/api/refresh-website`, {
      method: 'POST',
      headers: { 'x-refresh-key': refreshKey() },
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) req.payload.logger.warn(`Website refresh answered ${res.status}`)
  } catch (err) {
    // The website isn't running (e.g. a one-off script with the service stopped). Pages still
    // refresh on their own within 5 minutes.
    req.payload.logger.debug({ msg: 'Website not reachable for a refresh', err })
  }
}

export function refreshWebsite(req: PayloadRequest, context?: RequestContext): void {
  if (context?.skipRevalidate) return
  // A request from a browser (the admin) has a Host header; background jobs and scripts don't.
  if (!req.headers?.get('host')) {
    void askWebsiteToRefresh(req)
    return
  }
  try {
    expireCache()
  } catch {
    void askWebsiteToRefresh(req)
  }
}

export const refreshWebsiteEndpoint: Endpoint = {
  path: '/refresh-website',
  method: 'post',
  handler: async (req) => {
    const given = Buffer.from(req.headers.get('x-refresh-key') || '')
    const expected = Buffer.from(refreshKey())
    if (!isLocalRequest(req.headers) || given.length !== expected.length || !timingSafeEqual(given, expected)) {
      return Response.json({ errors: [{ message: 'Not found' }] }, { status: 404 })
    }
    expireCache()
    return Response.json({ ok: true })
  },
}

export const afterChangeRefresh = ({
  doc,
  previousDoc,
  req,
  context,
}: {
  doc: any
  previousDoc?: any
  req: PayloadRequest
  context: RequestContext
}) => {
  // Saving a draft of a page that was never published doesn't change the public site.
  if (!(doc?._status === 'draft' && previousDoc?._status !== 'published')) refreshWebsite(req, context)
  return doc
}

export const afterDeleteRefresh = ({ doc, req, context }: { doc: any; req: PayloadRequest; context: RequestContext }) => {
  refreshWebsite(req, context)
  return doc
}
