import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { isLockedOut, userKey } from '@/lib/twoStep'
import { currentUser } from './_shared'

export const dynamic = 'force-dynamic'

const MESSAGES: Record<string, string> = {
  wrong: "That code isn't right. Type the newest code from the app (they change every 30 seconds).",
  locked: 'Too many wrong codes. Wait 15 minutes, then try again.',
}

export default async function TwoStepPage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const { user, full } = await currentUser(await headers())
  if (!user) redirect('/two-step/logout')
  const { e } = await searchParams
  const locked = isLockedOut(userKey(user as any))

  if (!full?.twoStepEnabled) {
    return (
      <>
        <h1>2-step login isn&apos;t set up</h1>
        <p>
          To sign in from outside the studio, <b>{user.email}</b> needs 2-step login. Set it up once on the studio laptop: open{' '}
          <b>http://localhost:8096/two-step/setup</b> there and scan the code with your phone.
        </p>
        <a className="btn" href="/two-step/logout">
          Sign out
        </a>
      </>
    )
  }

  return (
    <>
      <h1>Enter your 6-digit code</h1>
      <p className="muted">
        Open Google Authenticator on your phone and type the code shown for <b>Anita&apos;s admin</b>.
      </p>
      {(locked || e) && <p className="err">{MESSAGES[locked ? 'locked' : (e as string)] ?? MESSAGES.wrong}</p>}
      {!locked && (
        <form method="post" action="/two-step/verify">
          <input
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]{6,7}"
            maxLength={7}
            required
            autoFocus
            aria-label="6-digit code"
          />
          <button className="btn" type="submit">
            Continue
          </button>
        </form>
      )}
      <a className="link" href="/two-step/logout">
        Sign out
      </a>
    </>
  )
}
