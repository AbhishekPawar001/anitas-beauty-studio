import type { Access } from 'payload'

type MaybeUser = { role?: string | null } | null | undefined

export const isOwner = (user: MaybeUser): boolean => user?.role === 'owner'

/** Any signed-in admin user (owner or sub-admin). Both may change all website content. */
export const loggedIn: Access = ({ req }) => Boolean(req.user)

export const anyone: Access = () => true

/** Visitors only ever see published pages; signed-in users also see drafts (for preview). */
export const publishedOrLoggedIn: Access = ({ req }) =>
  req.user ? true : { _status: { equals: 'published' } }
