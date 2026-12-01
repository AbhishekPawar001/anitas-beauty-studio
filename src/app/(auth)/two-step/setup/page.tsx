import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import QRCode from 'qrcode'
import { isLocalRequest, newSecretBase32, openSecret, sealSecret, totpFor } from '@/lib/twoStep'
import { currentUser } from '../_shared'

export const dynamic = 'force-dynamic'

/** Set up (or reset) 2-step login. Only works on the studio laptop itself (http://localhost:8096),
    so someone who only knows a password can't register their own phone from elsewhere. */
export default async function SetupPage({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string; reset?: string }> }) {
  const h = await headers()
  if (!isLocalRequest(h)) notFound()
  const { payload, user, full } = await currentUser(h)
  const sp = await searchParams

  if (!user) {
    return (
      <>
        <h1>Set up 2-step login</h1>
        <p>First sign in to the admin on this laptop with your email and password, then come back to this page.</p>
        <a className="btn" href="/admin/login?redirect=%2Ftwo-step%2Fsetup">
          Sign in
        </a>
      </>
    )
  }

  const isOwner = (user as any).role === 'owner'
  const others = isOwner
    ? (await payload.find({ collection: 'users', overrideAccess: true, depth: 0, limit: 50, where: { id: { not_equals: user.id } } })).docs
    : []

  const othersTable =
    others.length > 0 ? (
      <>
        <p className="muted" style={{ marginTop: 8 }}>
          Other admin users:
        </p>
        <table>
          <tbody>
            {others.map((u: any) => (
              <tr key={u.id}>
                <td>
                  {u.name}
                  <br />
                  <span className="muted">{u.email}</span>
                </td>
                <td>{u.twoStepEnabled ? 'On' : 'Not set up'}</td>
                <td style={{ textAlign: 'right' }}>
                  {u.twoStepEnabled && (
                    <form method="post" action="/two-step/setup/reset">
                      <input type="hidden" name="id" value={String(u.id)} />
                      <button className="link" type="submit">
                        Reset
                      </button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted">To set it up for someone else, they sign in on this laptop with their own account and open this page.</p>
      </>
    ) : null

  if (full?.twoStepEnabled) {
    return (
      <>
        <h1>2-step login is on</h1>
        {sp.ok && <p className="ok">Done. From now on, signing in from outside the studio asks for a code from your phone.</p>}
        <p>
          <b>{user.email}</b> signs in from outside the studio with the password plus the 6-digit code from Google Authenticator.
        </p>
        <p className="muted">New phone, or lost the old one? Reset, then set it up again with the new phone.</p>
        <form method="post" action="/two-step/setup/reset">
          <input type="hidden" name="id" value={String(user.id)} />
          <button className="link" type="submit">
            Reset my 2-step login
          </button>
        </form>
        {othersTable}
        <a className="btn" href="/admin">
          Go to the admin
        </a>
      </>
    )
  }

  // Keep the same pending secret across page reloads so an already-scanned code stays valid.
  let base32 = openSecret(full?.twoStepPending)
  if (!base32) {
    base32 = newSecretBase32()
    await payload.update({ collection: 'users', id: user.id, data: { twoStepPending: sealSecret(base32) } as any, overrideAccess: true })
  }
  const uri = totpFor(user.email as string, base32).toString()
  const svg = await QRCode.toString(uri, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })

  return (
    <>
      <h1>Set up 2-step login</h1>
      {sp.reset && <p className="ok">Reset done. Set it up again below.</p>}
      <p className="muted">
        For <b>{user.email}</b>. You only do this once per phone.
      </p>
      <ol>
        <li>
          Install <b>Google Authenticator</b> on your phone (free, from the Play Store or App Store).
        </li>
        <li>
          In the app, tap <b>+</b> then <b>Scan a QR code</b>, and scan this:
          <div className="qr" dangerouslySetInnerHTML={{ __html: svg }} />
          <span className="muted">Can&apos;t scan? Choose &quot;Enter a setup key&quot; and type:</span>
          <div className="key">{base32.match(/.{1,4}/g)?.join(' ')}</div>
        </li>
        <li>Type the 6-digit code the app now shows for &quot;Anita&apos;s admin&quot;:</li>
      </ol>
      {sp.e && <p className="err">That code isn&apos;t right. Type the newest code from the app.</p>}
      <form method="post" action="/two-step/setup/confirm">
        <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required aria-label="6-digit code" />
        <button className="btn" type="submit">
          Turn on 2-step login
        </button>
      </form>
      {othersTable}
    </>
  )
}
