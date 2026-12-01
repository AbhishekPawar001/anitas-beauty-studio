import path from 'path'
import type { CollectionConfig } from 'payload'
import { anyone, loggedIn } from '../access'
import { afterChangeRefresh, afterDeleteRefresh } from '../hooks/revalidate'

const webp = (quality: number) => ({ format: 'webp' as const, options: { quality } })

/** Photos for the website. Uploads are resized and converted to WebP automatically.
    SVG is not accepted (an SVG can carry scripts). */
export const Media: CollectionConfig = {
  slug: 'media',
  labels: { singular: 'Photo', plural: 'Photos' },
  admin: {
    group: 'Website',
    description:
      'Upload JPG, PNG or WebP photos; they are resized and compressed for you. Use folders (Home page, Categories, Makeup packages, Gallery) to keep them tidy. The logo and site icon live in Logo & icons.',
  },
  // Folders in the admin ("Browse by folder"). Only for organising; files and links don't change.
  folders: true,
  access: { read: anyone, create: loggedIn, update: loggedIn, delete: loggedIn },
  upload: {
    staticDir: path.resolve(process.cwd(), 'data', 'media'),
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif'],
    // Phone photos can be 4000px+; keep the stored original at most 2400px on its longest side.
    resizeOptions: { width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true },
    formatOptions: webp(84),
    imageSizes: [
      { name: 'thumb', width: 400, formatOptions: webp(78), withoutEnlargement: true },
      { name: 'card', width: 800, formatOptions: webp(80), withoutEnlargement: true },
      { name: 'large', width: 1600, formatOptions: webp(82), withoutEnlargement: true },
      // WhatsApp/Facebook link previews: JPEG, because not every app shows WebP previews.
      { name: 'og', width: 1200, height: 1200, fit: 'inside', formatOptions: { format: 'jpeg', options: { quality: 85 } } },
    ],
    // A replaced photo always gets a new file name, so browsers and Cloudflare may keep files for a day.
    modifyResponseHeaders: ({ headers }) => {
      headers.set('Cache-Control', 'public, max-age=86400')
      return headers
    },
    adminThumbnail: 'thumb',
    focalPoint: true,
    crop: true,
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      label: 'Description',
      admin: {
        description:
          'What the photo shows, for blind visitors and Google, e.g. "Bridal eye makeup being applied". Leave empty for purely decorative photos.',
      },
    },
  ],
  hooks: {
    afterChange: [afterChangeRefresh],
    afterDelete: [afterDeleteRefresh],
  },
}
