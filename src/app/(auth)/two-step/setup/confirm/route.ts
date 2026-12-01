import { NextResponse, type NextRequest } from 'next/server'
import { checkCode, isLocalRequest, openSecret, sameOrigin, userKey } from '@/lib/twoStep'
import { currentUser, seeOther } from '../../_shared'

export async function POST(req: NextRequest) {
  if (!isLocalRequest(req.headers)) return new NextResponse('Not found', { status: 404 })
  if (!sameOrigin(req.headers)) return new NextResponse('Forbidden', { status: 403 })
  const { payload, user, full } = await currentUser(req.headers)
  if (!user) return seeOther('/two-step/setup')

  const pending = openSecret(full?.twoStepPending)
  if (!pending) return seeOther('/two-step/setup')
  const code = String((await req.formData()).get('code') ?? '')
  if (!checkCode(userKey(user as any), pending, code)) return seeOther('/two-step/setup?e=wrong')

  await payload.update({
    collection: 'users',
    id: user.id,
    data: { twoStepSecret: full.twoStepPending, twoStepPending: null, twoStepEnabled: true } as any,
    overrideAccess: true,
  })
  payload.logger.info(`2-step login turned on for user ${user.id}`)
  return seeOther('/two-step/setup?ok=1')
}
