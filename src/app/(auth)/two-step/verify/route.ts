import { NextResponse, type NextRequest } from 'next/server'
import { checkCode, clearFails, isLockedOut, openSecret, recordFail, sameOrigin, signTfa, TFA_COOKIE, TOKEN_COOKIE, userKey } from '@/lib/twoStep'
import { currentUser, seeOther } from '../_shared'

export async function POST(req: NextRequest) {
  if (!sameOrigin(req.headers)) return new NextResponse('Forbidden', { status: 403 })
  const { payload, user, full } = await currentUser(req.headers)
  if (!user) return seeOther('/two-step/logout')

  const uid = userKey(user as any)
  if (isLockedOut(uid)) return seeOther('/two-step?e=locked')

  const secret = full?.twoStepEnabled ? openSecret(full.twoStepSecret) : null
  if (!secret) return seeOther('/two-step')

  const code = String((await req.formData()).get('code') ?? '')
  if (!checkCode(uid, secret, code)) {
    const locked = recordFail(uid)
    payload.logger.warn(`2-step login: wrong code for user ${user.id}${locked ? '; locked for 15 minutes' : ''}`)
    return seeOther(locked ? '/two-step?e=locked' : '/two-step?e=wrong')
  }

  clearFails(uid)
  const signed = signTfa(req.cookies.get(TOKEN_COOKIE)?.value ?? '')
  if (!signed) return seeOther('/two-step/logout')
  const res = seeOther('/admin')
  res.cookies.set(TFA_COOKIE, signed.value, { httpOnly: true, secure: true, sameSite: 'lax', path: '/', expires: signed.expires })
  return res
}
