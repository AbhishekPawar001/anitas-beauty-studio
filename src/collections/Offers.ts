import type { CollectionConfig, Condition } from 'payload'
import { loggedIn } from '../access'
import { LINK_HELP, servicePicks } from '../fields'
import { afterChangeRefresh, afterDeleteRefresh } from '../hooks/revalidate'
import { livePreviewOf } from '../lib/preview'

const kindIs =
  (...kinds: string[]): Condition =>
  (data) =>
    kinds.includes(data?.kind)

/** Discounts applied automatically in the cart and the WhatsApp booking message (no coupon codes).
    How several offers combine is explained in the collection description below and in src/lib/pricing.ts. */
export const Offers: CollectionConfig = {
  slug: 'offers',
  labels: { singular: 'Offer', plural: 'Offers & discounts' },
  versions: { maxPerDoc: 25 },
  admin: {
    useAsTitle: 'title',
    livePreview: livePreviewOf('home'),
    defaultColumns: ['title', 'kind', 'active', 'startsAt', 'endsAt'],
    group: 'Menu & prices',
    description:
      'Discounts the cart applies by itself. Order of use: combos and buy-one-get-one first, then each service gets its single best service discount, then the best whole-booking discount on what is left.',
  },
  // The website reads offers on the server; they are never exposed through the public API.
  access: { read: loggedIn, create: loggedIn, update: loggedIn, delete: loggedIn },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
      admin: { description: 'Shown to customers in the cart and the WhatsApp message, e.g. "Monsoon glow: 20% off facials".' },
    },
    {
      name: 'kind',
      type: 'radio',
      required: true,
      defaultValue: 'items',
      label: 'Type of offer',
      options: [
        { label: 'Discount on chosen services or categories', value: 'items' },
        { label: 'Discount on the whole booking', value: 'cart' },
        { label: 'Combo: a special price when booked together', value: 'combo' },
        { label: 'Buy one, get another free or cheaper', value: 'bundle' },
      ],
    },

    // --- What it applies to ---
    {
      name: 'services',
      type: 'relationship',
      relationTo: 'services',
      hasMany: true,
      maxDepth: 0,
      label: 'Services',
      admin: { condition: kindIs('items'), description: 'Both prices of a two-column row are discounted.' },
    },
    {
      name: 'categories',
      type: 'relationship',
      relationTo: 'categories',
      hasMany: true,
      maxDepth: 0,
      label: 'Whole categories',
      admin: { condition: kindIs('items'), description: 'Every service in these categories.' },
    },
    {
      ...servicePicks('comboItems', 'Services in the combo', {
        minRows: 2,
        description: 'The combo applies when the booking has all of these.',
      }),
      admin: { condition: kindIs('combo'), description: 'The combo applies when the booking has all of these.' },
    } as any,
    {
      name: 'buyServices',
      type: 'relationship',
      relationTo: 'services',
      hasMany: true,
      maxDepth: 0,
      label: 'When the booking has any of these services…',
      admin: { condition: kindIs('bundle') },
    },
    {
      name: 'buyCategories',
      type: 'relationship',
      relationTo: 'categories',
      hasMany: true,
      maxDepth: 0,
      label: '…or any service from these categories…',
      admin: { condition: kindIs('bundle') },
    },
    {
      ...servicePicks('getItems', '…these services get the discount', { minRows: 1 }),
      admin: { condition: kindIs('bundle'), description: 'Use 100% for "free".' },
    } as any,

    // --- How much ---
    {
      type: 'row',
      fields: [
        {
          name: 'discountType',
          type: 'select',
          required: true,
          defaultValue: 'percent',
          label: 'Discount',
          options: [
            { label: '% off', value: 'percent' },
            { label: '₹ off', value: 'amount' },
            { label: 'Combo price (₹)', value: 'fixed' },
          ],
          validate: (value: string | null | undefined, { siblingData }: { siblingData: any }) =>
            value === 'fixed' && siblingData?.kind !== 'combo' ? 'A fixed price only works for combos.' : true,
          admin: { width: '34%' },
        },
        {
          name: 'value',
          type: 'number',
          required: true,
          min: 0,
          label: 'Amount',
          validate: (value: number | null | undefined, { siblingData }: { siblingData: any }) => {
            if (typeof value !== 'number' || value < 0) return 'Enter a number of 0 or more.'
            if (siblingData?.discountType === 'percent' && value > 100) return 'A percentage can be at most 100.'
            return true
          },
          admin: { width: '33%', description: '20 means 20% or ₹20.' },
        },
        {
          name: 'maxDiscount',
          type: 'number',
          min: 0,
          label: 'Maximum discount (₹)',
          admin: { width: '33%', condition: (data) => data?.discountType === 'percent', description: 'Optional cap.' },
        },
      ],
    },

    // --- Conditions ---
    {
      type: 'collapsible',
      label: 'Conditions',
      admin: { initCollapsed: false },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'minSubtotal',
              type: 'number',
              min: 0,
              label: 'Minimum booking (₹)',
              admin: { width: '33%', description: 'Services total before discounts.' },
            },
            {
              name: 'where',
              type: 'select',
              required: true,
              defaultValue: 'both',
              label: 'Visit type',
              options: [
                { label: 'Studio and home', value: 'both' },
                { label: 'Studio only', value: 'studio' },
                { label: 'Home visits only', value: 'home' },
              ],
              admin: { width: '33%' },
            },
            {
              name: 'firstVisitOnly',
              type: 'checkbox',
              label: 'First visit only',
              admin: {
                width: '34%',
                description: 'The customer ticks "This is my first visit" in the cart. The inbox flags phone numbers that booked before.',
              },
            },
          ],
        },
      ],
    },

    // --- How it is shown ---
    {
      type: 'collapsible',
      label: 'On the website',
      fields: [
        {
          name: 'badge',
          type: 'text',
          maxLength: 24,
          label: 'Badge on service cards',
          admin: { description: 'Short, e.g. "20% OFF". Leave empty for an automatic badge.' },
        },
        { name: 'showInBanner', type: 'checkbox', label: 'Show in the offer strip on the home page' },
        {
          name: 'bannerText',
          type: 'textarea',
          label: 'Offer strip text',
          admin: { condition: (data) => Boolean(data?.showInBanner) },
        },
        {
          name: 'bannerSmallPrint',
          type: 'textarea',
          label: 'Offer strip small print',
          admin: { condition: (data) => Boolean(data?.showInBanner) },
        },
        {
          type: 'row',
          admin: { condition: (data) => Boolean(data?.showInBanner) },
          fields: [
            { name: 'bannerButtonLabel', type: 'text', label: 'Button label', admin: { width: '40%' } },
            { name: 'bannerButtonLink', type: 'text', label: 'Button link', admin: { width: '60%', description: LINK_HELP } },
          ],
        },
      ],
    },

    // --- Sidebar ---
    { name: 'active', type: 'checkbox', defaultValue: true, label: 'Active', admin: { position: 'sidebar' } },
    {
      name: 'startsAt',
      type: 'date',
      label: 'Starts',
      admin: { position: 'sidebar', date: { pickerAppearance: 'dayAndTime' }, description: 'Optional.' },
    },
    {
      name: 'endsAt',
      type: 'date',
      label: 'Ends',
      admin: { position: 'sidebar', date: { pickerAppearance: 'dayAndTime' }, description: 'Optional.' },
    },
    { name: 'notes', type: 'textarea', label: 'Private notes', admin: { position: 'sidebar' } },
  ],
  hooks: {
    afterChange: [afterChangeRefresh],
    afterDelete: [afterDeleteRefresh],
  },
}
