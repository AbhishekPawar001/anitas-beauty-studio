import { revalidatePath, revalidateTag } from 'next/cache'
import type { PayloadRequest, RequestContext } from 'payload'

/** Every public page reads its content through the "cms" cache tag. After any change, expire it so the
    next visitor gets fresh pages. Outside the Next.js server (seed script, CLI) there is no cache to
    expire, so failures are ignored. */
export function refreshWebsite(req: PayloadRequest, context?: RequestContext): void {
  if (context?.skipRevalidate) return
  try {
    revalidateTag('cms', { expire: 0 })
    revalidatePath('/', 'layout')
  } catch (err) {
    req.payload.logger.debug({ msg: 'Website cache not refreshed (not running inside Next.js)', err })
  }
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
