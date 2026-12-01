import { NextResponse, type NextRequest } from 'next/server'
import { isLocalRequest, sameOrigin } from '@/lib/twoStep'
import { currentUser, seeOther } from '../../_shared'

/** Turns 2-step login off for a user so it can be set up again (e.g. new phone).
    Anyone may reset their own; only the owner may reset someone else's. Studio laptop only. */
export async function POST(req: NextRequest) {
  if (!isLocalRequest(req.headers)) return new NextResponse('Not found', { status: 404 })
  if (!sameOrigin(req.headers)) return new NextResponse('Forbidden', { status: 403 })
  const { payload, user } = await currentUser(req.headers)
  if (!user) return seeOther('/two-step/setup')

  const target = String((await req.formData()).get('id') ?? user.id)
  if (target !== String(user.id) && (user as any).role !== 'owner') return new NextResponse('Forbidden', { status: 403 })

  await payload.update({
    collection: 'users',
    id: target,
    data: { twoStepEnabled: false, twoStepSecret: null, twoStepPending: null } as any,
    overrideAccess: true,
  })
  payload.logger.info(`2-step login reset for user ${target} by user ${user.id}`)
  return seeOther(target === String(user.id) ? '/two-step/setup?reset=1' : '/two-step/setup')
}
