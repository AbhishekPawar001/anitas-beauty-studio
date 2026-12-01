import { APIError, type GlobalConfig } from 'payload'
import { anyone, loggedIn } from '../access'
import { afterChangeRefresh } from '../hooks/revalidate'
import { livePreviewOf } from '../lib/preview'

/** Website → Logo & icons. Empty fields fall back to the original files in public\assets. */
export const Branding: GlobalConfig = {
  slug: 'branding',
  label: 'Logo & icons',
  admin: {
    group: 'Website',
    description:
      'The logo in the header and footer, and the small icon shown in browser tabs and on phone home screens. Leave a field empty to use the original design.',
    livePreview: livePreviewOf('home'),
  },
  versions: { max: 15 },
  access: { read: anyone, update: loggedIn },
  fields: [
    {
      name: 'logo',
      type: 'upload',
      relationTo: 'brand-files',
      label: 'Logo for light backgrounds',
      admin: {
        description: 'The header in light mode. SVG or PNG with a transparent background, wide (about 3 : 1). Shown 40 px high.',
      },
    },
    {
      name: 'logoDark',
      type: 'upload',
      relationTo: 'brand-files',
      label: 'Logo for dark backgrounds',
      admin: { description: 'The footer, and the header when the visitor’s phone or computer is in dark mode.' },
    },
    {
      name: 'icon',
      type: 'upload',
      relationTo: 'brand-files',
      label: 'Site icon (browser tab and phone home screen)',
      admin: {
        description: 'A square PNG, at least 512 × 512 pixels. All the smaller icon sizes are made from it automatically.',
      },
    },
  ],
  hooks: {
    beforeChange: [
      async ({ data, req }) => {
        const id = data.icon && typeof data.icon === 'object' ? data.icon.id : data.icon
        if (id) {
          const f: any = await req.payload.findByID({ collection: 'brand-files', id, depth: 0, req })
          const ok = ['image/png', 'image/webp'].includes(f?.mimeType) && f.width === f.height && f.width >= 512
          if (!ok) {
            throw new APIError(
              `The site icon must be a square PNG of at least 512 × 512 pixels (this file is ${f?.width ?? '?'} × ${f?.height ?? '?'}, ${f?.mimeType ?? 'unknown type'}).`,
              400,
              undefined,
              true,
            )
          }
        }
        return data
      },
    ],
    afterChange: [afterChangeRefresh],
  },
}
