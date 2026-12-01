import { APIError, type CollectionConfig } from 'payload'
import { isOwner, loggedIn } from '../access'

/** Admin accounts: the owner and (optionally) one staff sub-admin. Both can edit everything on the
    website; only the owner can add, remove or change the role of admin users. */
export const Users: CollectionConfig = {
  slug: 'users',
  labels: { singular: 'Admin user', plural: 'Admin users' },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'email', 'role'],
    group: 'Settings',
  },
  auth: {
    maxLoginAttempts: 5,
    lockTime: 15 * 60 * 1000, // 15 minutes after 5 wrong passwords
    tokenExpiration: 12 * 60 * 60, // stay signed in for 12 hours
    cookies: { secure: true, sameSite: 'Lax' },
  },
  access: {
    read: loggedIn,
    create: ({ req }) => isOwner(req.user),
    update: ({ req }) => (isOwner(req.user) ? true : req.user ? { id: { equals: req.user.id } } : false),
    delete: ({ req }) => isOwner(req.user),
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    {
      name: 'role',
      type: 'select',
      required: true,
      defaultValue: 'subadmin',
      options: [
        { label: 'Owner', value: 'owner' },
        { label: 'Sub-admin (staff)', value: 'subadmin' },
      ],
      access: {
        update: ({ req }) => isOwner(req.user),
      },
      admin: {
        description:
          'Both roles can change everything on the website. Only the owner can add or remove admin users. The first account is always the owner.',
      },
    },
    {
      name: 'twoStepEnabled',
      type: 'checkbox',
      label: '2-step login is set up',
      defaultValue: false,
      access: { create: () => false, update: () => false },
      admin: {
        position: 'sidebar',
        readOnly: true,
        description:
          'Needed to sign in from outside the studio laptop. Set it up, or reset it for a new phone, on the studio laptop at http://localhost:8096/two-step/setup',
      },
    },
    // Authenticator secrets (encrypted). Hidden from every API; only the setup pages write them.
    { name: 'twoStepSecret', type: 'text', hidden: true, access: { read: () => false, create: () => false, update: () => false } },
    { name: 'twoStepPending', type: 'text', hidden: true, access: { read: () => false, create: () => false, update: () => false } },
  ],
  hooks: {
    beforeChange: [
      async ({ req, operation, data, originalDoc }) => {
        if (operation === 'create') {
          const { totalDocs } = await req.payload.count({ collection: 'users', overrideAccess: true, req })
          if (totalDocs === 0) data.role = 'owner'
        }
        if (operation === 'update' && originalDoc?.role === 'owner' && data.role && data.role !== 'owner') {
          const { totalDocs } = await req.payload.count({
            collection: 'users',
            where: { role: { equals: 'owner' } },
            overrideAccess: true,
            req,
          })
          if (totalDocs <= 1) throw new APIError('There must always be at least one owner.', 400, undefined, true)
        }
        return data
      },
    ],
    beforeDelete: [
      async ({ req, id }) => {
        if (req.user && String(req.user.id) === String(id)) {
          throw new APIError("You can't delete your own account.", 400, undefined, true)
        }
      },
    ],
  },
}
