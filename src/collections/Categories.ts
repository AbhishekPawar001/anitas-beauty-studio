import { APIError, type CollectionConfig } from 'payload'
import { anyone, loggedIn } from '../access'
import { afterChangeRefresh, afterDeleteRefresh } from '../hooks/revalidate'
import { slugify } from '../lib/slug'
import { livePreviewOf } from '../lib/preview'

/** Treatment families on the price list (Clean-ups & Facials, Waxing, ...). */
export const Categories: CollectionConfig = {
  slug: 'categories',
  labels: { singular: 'Category', plural: 'Categories' },
  orderable: true,
  versions: { maxPerDoc: 25 },
  admin: {
    useAsTitle: 'name',
    livePreview: livePreviewOf('category'),
    defaultColumns: ['name', 'blurb', 'hidden'],
    group: 'Menu & prices',
    description: 'Treatment families on the price list. Drag the handle at the left of a row to change their order on the website.',
  },
  access: { read: anyone, create: loggedIn, update: loggedIn, delete: loggedIn },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'blurb', type: 'textarea', required: true, label: 'Short description' },
    { name: 'image', type: 'upload', relationTo: 'media', required: true, label: 'Photo' },
    {
      name: 'columns',
      type: 'array',
      label: 'Price columns',
      maxRows: 2,
      labels: { singular: 'Column', plural: 'Columns' },
      admin: {
        description:
          'Only for categories priced in two columns, like Clean-up / Facial or Normal / Rica. Leave empty when every service has one price.',
      },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'label', type: 'text', required: true, admin: { width: '60%' } },
            {
              name: 'code',
              type: 'text',
              admin: { width: '40%', readOnly: true, description: 'Set automatically; never changes.' },
            },
          ],
        },
      ],
    },
    {
      name: 'nameFormat',
      type: 'text',
      label: 'Service name in the cart',
      defaultValue: '{item} {col}',
      admin: {
        condition: (data) => Boolean(data?.columns?.length),
        description: '{item} is the row and {col} the column. "{item} Wax ({col})" gives "Full Arms Wax (Rica)".',
      },
    },
    {
      name: 'services',
      type: 'join',
      collection: 'services',
      on: 'category',
      label: 'Services in this category',
      defaultLimit: 50,
      admin: { defaultColumns: ['name', 'price', 'price2', 'startingPrice', 'hidden'] },
    },
    { name: 'hidden', type: 'checkbox', label: 'Hide from the website', admin: { position: 'sidebar' } },
    {
      name: 'code',
      type: 'text',
      unique: true,
      index: true,
      admin: {
        position: 'sidebar',
        readOnly: true,
        description: 'Set automatically when the category is created, and never changes. Used in service codes.',
      },
    },
  ],
  hooks: {
    beforeChange: [
      async ({ data, req, originalDoc }) => {
        if (!originalDoc?.code && !data.code) {
          const base = slugify(data.name) || 'category'
          let code = base
          for (let n = 2; (await req.payload.count({ collection: 'categories', where: { code: { equals: code } }, req })).totalDocs; n++)
            code = `${base}-${n}`
          data.code = code
        } else if (originalDoc?.code) {
          data.code = originalDoc.code // codes are permanent
        }
        if (Array.isArray(data.columns)) {
          const old = new Map((originalDoc?.columns ?? []).map((c: any) => [c.id, c.code]))
          data.columns = data.columns.map((c: any) => ({ ...c, code: c.code || old.get(c.id) || slugify(c.label) }))
        }
        return data
      },
    ],
    afterChange: [
      async (args) => {
        const { doc, previousDoc, req, operation } = args
        // Service names and price codes include the category name/columns; refresh them when those change.
        if (
          operation === 'update' &&
          (doc.name !== previousDoc?.name ||
            JSON.stringify((doc.columns ?? []).map((c: any) => [c.label, c.code])) !==
              JSON.stringify((previousDoc?.columns ?? []).map((c: any) => [c.label, c.code])) ||
            doc.nameFormat !== previousDoc?.nameFormat)
        ) {
          await req.payload.update({
            collection: 'services',
            where: { category: { equals: doc.id } },
            data: {},
            req,
            context: { ...args.context, skipRevalidate: true },
          })
        }
        return afterChangeRefresh(args)
      },
    ],
    beforeDelete: [
      async ({ req, id }) => {
        const { totalDocs } = await req.payload.count({ collection: 'services', where: { category: { equals: id } }, req })
        if (totalDocs)
          throw new APIError(
            `This category still has ${totalDocs} service(s). Move them to another category or delete them first.`,
            400,
            undefined,
            true,
          )
      },
    ],
    afterDelete: [afterDeleteRefresh],
  },
}
