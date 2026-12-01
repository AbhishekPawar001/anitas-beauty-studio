import { APIError, type CollectionConfig } from 'payload'
import { loggedIn, publishedOrLoggedIn } from '../access'
import { pageBlocks } from '../blocks'
import { afterChangeRefresh, afterDeleteRefresh } from '../hooks/revalidate'
import { pagesLivePreview, previewButtonURL } from '../lib/preview'

/** Pages the booking flow depends on. They can be edited freely but not deleted or moved. */
export const CORE_PAGES = ['home', 'services', 'packages', 'build', 'cart', 'contact']

export const pagePath = (slug: string) => (slug === 'home' ? '/' : `/${slug}`)

/** Addresses the website itself uses; a page with one of these names could never be opened. */
const RESERVED_SLUGS = ['admin', 'api', 'assets', 'preview', 'two-step']

export const Pages: CollectionConfig = {
  slug: 'pages',
  labels: { singular: 'Page', plural: 'Pages' },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'slug', '_status', 'updatedAt'],
    group: 'Website',
    description:
      'Each page is a stack of sections. Open a page, edit any section, drag sections to reorder them, then press Publish. The preview beside the editor shows your changes as you type; visitors only see them after Publish. To publish later, use the arrow next to Publish.',
    livePreview: pagesLivePreview,
    preview: (doc, { req }) => previewButtonURL(doc as { id?: number }, req),
  },
  versions: {
    drafts: { autosave: { interval: 800 }, schedulePublish: true },
    maxPerDoc: 40,
  },
  access: { read: publishedOrLoggedIn, create: loggedIn, update: loggedIn, delete: loggedIn },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
      admin: { description: 'Shown in the browser tab, on Google and in WhatsApp link previews.' },
    },
    {
      name: 'description',
      type: 'textarea',
      label: 'Short description',
      admin: { description: 'One or two sentences for Google results and WhatsApp link previews.' },
    },
    {
      name: 'layout',
      type: 'blocks',
      label: 'Sections',
      labels: { singular: 'Section', plural: 'Sections' },
      blocks: pageBlocks,
    },
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      label: 'Web address',
      admin: {
        position: 'sidebar',
        description: '"home" is the home page; "about" would be anitasbeautystudio.in/about. Lowercase letters, numbers and dashes.',
      },
      validate: (value: string | null | undefined) => {
        if (typeof value !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) return 'Use lowercase letters, numbers and dashes only.'
        if (RESERVED_SLUGS.includes(value)) return `"${value}" is used by the website itself. Choose another web address.`
        return true
      },
    },
    {
      name: 'shareImage',
      type: 'upload',
      relationTo: 'media',
      label: 'Link preview image',
      admin: { position: 'sidebar', description: 'Optional. Without one, the image from Studio details is used.' },
    },
  ],
  hooks: {
    beforeChange: [
      ({ data, originalDoc }) => {
        if (originalDoc?.slug && CORE_PAGES.includes(originalDoc.slug) && data.slug && data.slug !== originalDoc.slug) {
          throw new APIError(`The web address of the "${originalDoc.title}" page can't be changed.`, 400, undefined, true)
        }
        return data
      },
    ],
    afterChange: [afterChangeRefresh],
    beforeDelete: [
      async ({ req, id }) => {
        const page = await req.payload.findByID({ collection: 'pages', id, depth: 0, req, draft: true })
        if (page && CORE_PAGES.includes(page.slug)) {
          throw new APIError(`The "${page.title}" page is part of the booking flow and can't be deleted.`, 400, undefined, true)
        }
      },
    ],
    afterDelete: [afterDeleteRefresh],
  },
}
