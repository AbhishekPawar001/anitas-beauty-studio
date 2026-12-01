import type { NextRequest } from 'next/server'
import { createLocalReq, logoutOperation } from 'payload'
import { clearLoginCookies, getPayloadClient, seeOther } from '../_shared'

/** Signs out: ends this login session on the server (Payload's own logout, so the old token stops
    working even if it was copied) and clears both cookies. */
async function signOut(req: NextRequest) {
  try {
    const payload = await getPayloadClient()
    const { user } = await payload.auth({ headers: req.headers })
    if (user) {
      const localReq = await createLocalReq({ user: user as any }, payload)
      await logoutOperation({ collection: payload.collections.users, req: localReq } as any)
    }
  } catch (err) {
    console.warn('2-step sign out: server session not removed', err)
  }
  return clearLoginCookies(seeOther('/admin/login'))
}

export const GET = signOut
export const POST = signOut
