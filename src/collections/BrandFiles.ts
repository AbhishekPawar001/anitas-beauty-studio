import path from 'path'
import type { CollectionConfig } from 'payload'
import { anyone, loggedIn } from '../access'
import { afterChangeRefresh, afterDeleteRefresh } from '../hooks/revalidate'

/* Logo and icon files, kept apart from photos (own list in the admin, own folder on disk:
   data\brand). They are chosen on Website → Logo & icons. Square PNG uploads get the icon sizes
   browsers and phones need; SVG files are stored as they are. */

const png = { format: 'png' as const, options: { compressionLevel: 9 } }
const square = (name: string, size: number) => ({
  name,
  width: size,
  height: size,
  fit: 'contain' as const,
  background: { r: 0, g: 0, b: 0, alpha: 0 },
  withoutEnlargement: false,
  formatOptions: png,
})

export const BrandFiles: CollectionConfig = {
  slug: 'brand-files',
  labels: { singular: 'Logo or icon file', plural: 'Logo & icon files' },
  admin: {
    group: 'Website',
    description: 'Files for Website → Logo & icons. Stored separately from photos (data\\brand on the PC).',
    defaultColumns: ['filename', 'alt', 'width', 'height', 'updatedAt'],
  },
  access: { read: anyone, create: loggedIn, update: loggedIn, delete: loggedIn },
  upload: {
    staticDir: path.resolve(process.cwd(), 'data', 'brand'),
    mimeTypes: ['image/svg+xml', 'image/png', 'image/webp'],
    imageSizes: [square('icon32', 32), square('icon180', 180), square('icon192', 192), square('icon512', 512)],
    // SVG files may contain scripts. Opened directly, the browser must not run them (sandbox);
    // shown with <img> on the website they never run anyway.
    modifyResponseHeaders: ({ headers }) => {
      headers.set('Cache-Control', 'public, max-age=86400')
      headers.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox")
      headers.set('X-Content-Type-Options', 'nosniff')
      return headers
    },
  },
  fields: [{ name: 'alt', type: 'text', label: 'Description' }],
  hooks: {
    afterChange: [afterChangeRefresh],
    afterDelete: [afterDeleteRefresh],
  },
}
