import type { CollectionConfig } from 'payload'
import { anyone, loggedIn } from '../access'
import { afterChangeRefresh, afterDeleteRefresh } from '../hooks/revalidate'
import { slugify } from '../lib/slug'
import { livePreviewOf } from '../lib/preview'

/** One row of the printed price list. Rows in two-column categories carry two prices
    (e.g. Full Arms: Normal ₹400 / Rica ₹600); each price is bookable on its own. */
export const Services: CollectionConfig = {
  slug: 'services',
  labels: { singular: 'Service', plural: 'Services' },
  orderable: true,
  versions: { maxPerDoc: 25 },
  admin: {
    useAsTitle: 'label',
    livePreview: livePreviewOf('service'),
    defaultColumns: ['name', 'category', 'price', 'price2', 'startingPrice', 'hidden'],
    listSearchableFields: ['name', 'label'],
    group: 'Menu & prices',
    pagination: { defaultLimit: 200, limits: [50, 100, 200] },
    description:
      'Every row of the price list. Drag rows to reorder. Facials, threading and waxing have two prices per row (e.g. Normal and Rica).',
  },
  access: { read: anyone, create: loggedIn, update: loggedIn, delete: loggedIn },
  fields: [
    {
      name: 'name',
      type: 'text',
      required: true,
      admin: {
        description:
          'For two-column categories just the row, e.g. "Full Arms". The cart shows the full name, e.g. "Full Arms Wax (Rica)".',
      },
    },
    { name: 'category', type: 'relationship', relationTo: 'categories', required: true, maxDepth: 0 },
    {
      type: 'row',
      fields: [
        {
          name: 'price',
          type: 'number',
          label: 'Price (₹)',
          min: 0,
          admin: { width: '50%', description: 'In two-column categories: the first column (Clean-up, Threading, Normal).' },
          validate: (value: number | null | undefined, { siblingData }: { siblingData: any }) => {
            if (typeof value === 'number' && value < 0) return "A price can't be negative."
            if (value == null && siblingData?.price2 == null) return 'Enter a price.'
            return true
          },
        },
        {
          name: 'price2',
          type: 'number',
          label: 'Second-column price (₹)',
          min: 0,
          admin: {
            width: '50%',
            description: 'Only for two-column categories (Facial, Wax, Rica). Leave empty if not offered.',
          },
        },
      ],
    },
    { name: 'startingPrice', type: 'checkbox', label: 'Starting price (shown as "from ₹…")' },
    {
      name: 'image',
      type: 'upload',
      relationTo: 'media',
      label: 'Photo (optional)',
      admin: { description: 'Shown on cards. Without one, the category photo is used.' },
    },
    { name: 'hidden', type: 'checkbox', label: 'Hide from the website', admin: { position: 'sidebar' } },
    {
      name: 'code',
      type: 'text',
      unique: true,
      index: true,
      admin: { position: 'sidebar', readOnly: true, description: 'Set automatically when the service is created; never changes.' },
    },
    {
      name: 'priceCodes',
      type: 'text',
      label: 'Price codes',
      admin: {
        position: 'sidebar',
        readOnly: true,
        description: 'Write one of these in any page text to show this price live, e.g. "Bridal makeup from {price:makeup-bridal-makeup}".',
      },
    },
    { name: 'label', type: 'text', admin: { hidden: true } },
  ],
  hooks: {
    beforeChange: [
      async ({ data, req, originalDoc }) => {
        const categoryId = data.category ?? originalDoc?.category
        const category = categoryId
          ? await req.payload.findByID({ collection: 'categories', id: typeof categoryId === 'object' ? categoryId.id : categoryId, depth: 0, req })
          : null
        const name = data.name ?? originalDoc?.name ?? ''
        if (originalDoc?.code) data.code = originalDoc.code
        else if (!data.code) {
          const base = `${category?.code ?? 'service'}-${slugify(name)}`
          let code = base
          for (let n = 2; (await req.payload.count({ collection: 'services', where: { code: { equals: code } }, req })).totalDocs; n++)
            code = `${base}-${n}`
          data.code = code
        }
        const cols: any[] = category?.columns ?? []
        const price = data.price !== undefined ? data.price : originalDoc?.price
        const price2 = data.price2 !== undefined ? data.price2 : originalDoc?.price2
        data.priceCodes = cols.length
          ? cols
              .map((c, i) => ((i === 0 ? price : price2) != null ? `{price:${data.code}-${c.code}}` : null))
              .filter(Boolean)
              .join('  ')
          : `{price:${data.code}}`
        data.label = category ? `${name} · ${category.name}` : name
        return data
      },
    ],
    afterChange: [afterChangeRefresh],
    afterDelete: [afterDeleteRefresh],
  },
}
