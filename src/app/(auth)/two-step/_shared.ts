import config from '@payload-config'
import { NextResponse } from 'next/server'
import { getPayload } from 'payload'
import { TFA_COOKIE, TOKEN_COOKIE } from '@/lib/twoStep'

export const getPayloadClient = () => getPayload({ config })

/** 303 redirect with a relative Location, so it stays on whatever address the browser used. */
export const seeOther = (path: string) => new NextResponse(null, { status: 303, headers: { Location: path } })

export function clearLoginCookies(res: NextResponse) {
  for (const name of [TOKEN_COOKIE, TFA_COOKIE]) res.cookies.set(name, '', { path: '/', expires: new Date(0) })
  return res
}

/** The signed-in admin user, with the hidden 2-step fields. */
export async function currentUser(headers: Headers) {
  const payload = await getPayloadClient()
  const { user } = await payload.auth({ headers })
  if (!user) return { payload, user: null, full: null }
  const full: any = await payload.findByID({
    collection: 'users',
    id: user.id,
    depth: 0,
    overrideAccess: true,
    showHiddenFields: true,
  })
  return { payload, user, full }
}
