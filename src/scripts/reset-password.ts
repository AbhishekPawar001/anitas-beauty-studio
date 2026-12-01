/* Sets a new password for an admin user and clears any login lockout. Run on the PC itself:
     $env:EMAIL = 'name@example.com'; $env:NEW_PASSWORD = 'a long new password'
     npm run payload -- run src/scripts/reset-password.ts
     Remove-Item Env:EMAIL, Env:NEW_PASSWORD
   (No email service is configured, so the admin's "forgot password" email can't be delivered.) */
import config from '@payload-config'
import { getPayload } from 'payload'

const email = (process.env.EMAIL || '').trim().toLowerCase()
const password = process.env.NEW_PASSWORD || ''
if (!email || password.length < 10) {
  console.error('Set EMAIL and NEW_PASSWORD (at least 10 characters) first. See the comment at the top of this file.')
  process.exit(1)
}

const payload = await getPayload({ config })
const { docs } = await payload.find({ collection: 'users', where: { email: { equals: email } }, limit: 1, overrideAccess: true })
if (!docs.length) {
  console.error(`No admin user with the email ${email}.`)
  process.exit(1)
}
await payload.update({ collection: 'users', id: docs[0].id, data: { password } as any, overrideAccess: true })
// (Payload's type asks for a password here too, but unlocking only uses the email.)
await payload.unlock({ collection: 'users', data: { email } as any, overrideAccess: true })
console.log(`Password changed and lockout cleared for ${email}. 2-step login is unchanged.`)
process.exit(0)
