import type { Block } from 'payload'
import { buttonGroup, buttonsField, FORMAT_HELP, headFields, iconField, LINK_HELP, servicePicks } from './fields'

/* Page sections. Each block matches one kind of section on the website; pages are built by
   stacking blocks, and every text, photo, button and card inside them is editable. */

const hero: Block = {
  slug: 'hero',
  labels: { singular: 'Home: big intro', plural: 'Home: big intro' },
  fields: [
    { name: 'eyebrow', type: 'text', label: 'Small label above the heading' },
    {
      name: 'heading',
      type: 'text',
      required: true,
      admin: { description: 'Put *stars* around words to show them in the accent colour, e.g. "Unhurried beauty, *at our studio*".' },
    },
    { name: 'lede', type: 'textarea', label: 'Intro text', admin: { description: FORMAT_HELP } },
    {
      name: 'chips',
      type: 'array',
      label: 'Trust chips',
      maxRows: 4,
      labels: { singular: 'Chip', plural: 'Chips' },
      fields: [{ type: 'row', fields: [iconField, { name: 'text', type: 'text', required: true, admin: { width: '70%' } }] }],
    },
    buttonsField(2),
    {
      name: 'facts',
      type: 'array',
      label: 'Numbers',
      maxRows: 3,
      labels: { singular: 'Number', plural: 'Numbers' },
      admin: { description: 'Write {services} for the live count of services, {categories} for categories.' },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'value', type: 'text', required: true, admin: { width: '30%' } },
            { name: 'label', type: 'text', required: true, admin: { width: '70%' } },
          ],
        },
      ],
    },
    { name: 'image', type: 'upload', relationTo: 'media', required: true, label: 'Photo' },
    {
      name: 'priceCard',
      type: 'group',
      label: 'Price card on the photo',
      fields: [
        { name: 'title', type: 'text', admin: { description: 'Leave empty to hide the card.' } },
        servicePicks('items', 'Services with live prices', { maxRows: 3 }),
      ],
    },
  ],
}

const offerBand: Block = {
  slug: 'offerBand',
  labels: { singular: 'Offer strip', plural: 'Offer strips' },
  fields: [
    {
      name: 'source',
      type: 'radio',
      defaultValue: 'manual',
      label: 'What to show',
      options: [
        { label: 'The text written below', value: 'manual' },
        { label: 'Active offers marked "Show in the offer strip" (hidden when there are none)', value: 'offers' },
      ],
    },
    {
      name: 'title',
      type: 'text',
      label: 'Bold start',
      admin: { condition: (_, s) => s?.source !== 'offers', description: 'e.g. "First visit offer:"' },
    },
    { name: 'text', type: 'textarea', admin: { condition: (_, s) => s?.source !== 'offers', description: FORMAT_HELP } },
    { name: 'smallPrint', type: 'textarea', label: 'Small print', admin: { condition: (_, s) => s?.source !== 'offers' } },
    buttonGroup(),
  ],
}

const promise: Block = {
  slug: 'promise',
  labels: { singular: 'Promise strip', plural: 'Promise strips' },
  fields: [
    {
      name: 'items',
      type: 'array',
      minRows: 1,
      maxRows: 6,
      labels: { singular: 'Promise', plural: 'Promises' },
      fields: [
        { name: 'title', type: 'text', required: true },
        { name: 'text', type: 'textarea', required: true },
      ],
    },
  ],
}

const categoryGrid: Block = {
  slug: 'categoryGrid',
  labels: { singular: 'Category cards', plural: 'Category cards' },
  fields: [
    ...headFields({ lede: false }),
    {
      name: 'lede',
      type: 'textarea',
      label: 'Intro text',
      admin: { description: 'Write {categories} and {services} for the live counts. ' + FORMAT_HELP },
    },
    buttonGroup(),
  ],
}

const quickPicks: Block = {
  slug: 'quickPicks',
  labels: { singular: 'Quick picks (service cards)', plural: 'Quick picks' },
  fields: [
    ...headFields({ lede: false }),
    { name: 'showTabs', type: 'checkbox', defaultValue: true, label: 'Show category filter buttons' },
    servicePicks('items', 'Services', { minRows: 1 }),
  ],
}

const packageCards: Block = {
  slug: 'packageCards',
  labels: { singular: 'Package cards', plural: 'Package cards' },
  fields: [
    ...headFields({ headingRequired: false }),
    buttonGroup('button', 'Button next to the heading'),
    { name: 'tinted', type: 'checkbox', label: 'Tinted background' },
    servicePicks('items', 'Cards', { minRows: 1, description: 'Each card shows the service photo, name, price and an "Add to cart" button.' }),
    {
      name: 'customCard',
      type: 'group',
      label: 'Extra card at the end',
      fields: [
        { name: 'show', type: 'checkbox', label: 'Show this card' },
        { name: 'label', type: 'text', label: 'Small label', admin: { condition: (_, s) => Boolean(s?.show) } },
        { name: 'title', type: 'text', admin: { condition: (_, s) => Boolean(s?.show) } },
        { name: 'text', type: 'textarea', admin: { condition: (_, s) => Boolean(s?.show) } },
        {
          type: 'row',
          admin: { condition: (_, s) => Boolean(s?.show) },
          fields: [
            { name: 'buttonLabel', type: 'text', admin: { width: '40%' } },
            { name: 'buttonLink', type: 'text', admin: { width: '60%', description: LINK_HELP } },
          ],
        },
      ],
    },
  ],
}

const features: Block = {
  slug: 'features',
  labels: { singular: 'Feature cards (with icons)', plural: 'Feature cards' },
  fields: [
    ...headFields(),
    {
      name: 'items',
      type: 'array',
      minRows: 1,
      labels: { singular: 'Card', plural: 'Cards' },
      fields: [
        { type: 'row', fields: [iconField, { name: 'title', type: 'text', required: true, admin: { width: '70%' } }] },
        { name: 'text', type: 'textarea', required: true },
      ],
    },
  ],
}

const splitBand: Block = {
  slug: 'splitBand',
  labels: { singular: 'Photo with text', plural: 'Photo with text' },
  fields: [
    { name: 'dark', type: 'checkbox', defaultValue: true, label: 'Dark background' },
    { name: 'image', type: 'upload', relationTo: 'media', required: true, label: 'Photo' },
    ...headFields(),
    {
      name: 'points',
      type: 'array',
      label: 'Ticked points',
      labels: { singular: 'Point', plural: 'Points' },
      admin: { description: FORMAT_HELP },
      fields: [{ name: 'text', type: 'text', required: true }],
    },
    buttonsField(2),
  ],
}

const visitCards: Block = {
  slug: 'visitCards',
  labels: { singular: 'Photo cards (studio / home)', plural: 'Photo cards' },
  fields: [
    ...headFields({ lede: false }),
    {
      name: 'cards',
      type: 'array',
      minRows: 1,
      maxRows: 3,
      labels: { singular: 'Card', plural: 'Cards' },
      fields: [
        { name: 'image', type: 'upload', relationTo: 'media', required: true, label: 'Photo' },
        { name: 'title', type: 'text', required: true },
        { name: 'text', type: 'textarea' },
        {
          name: 'points',
          type: 'array',
          labels: { singular: 'Point', plural: 'Points' },
          fields: [{ name: 'text', type: 'text', required: true }],
        },
      ],
    },
  ],
}

const steps: Block = {
  slug: 'steps',
  labels: { singular: 'Numbered steps', plural: 'Numbered steps' },
  fields: [
    ...headFields({ lede: false }),
    {
      name: 'steps',
      type: 'array',
      minRows: 1,
      labels: { singular: 'Step', plural: 'Steps' },
      fields: [
        { name: 'title', type: 'text', required: true },
        { name: 'text', type: 'textarea' },
      ],
    },
  ],
}

const gallery: Block = {
  slug: 'gallery',
  labels: { singular: 'Photo gallery', plural: 'Photo galleries' },
  fields: [
    ...headFields({ lede: false }),
    buttonGroup(),
    {
      name: 'images',
      type: 'array',
      minRows: 1,
      labels: { singular: 'Photo', plural: 'Photos' },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'image', type: 'upload', relationTo: 'media', required: true, admin: { width: '65%' } },
            {
              name: 'shape',
              type: 'select',
              defaultValue: 'normal',
              required: true,
              options: [
                { label: 'Square', value: 'normal' },
                { label: 'Wide', value: 'wide' },
                { label: 'Tall', value: 'tall' },
              ],
              admin: { width: '35%' },
            },
          ],
        },
      ],
    },
  ],
}

const faq: Block = {
  slug: 'faq',
  labels: { singular: 'Questions and answers', plural: 'Questions and answers' },
  fields: [
    ...headFields(),
    { name: 'openFirst', type: 'checkbox', defaultValue: true, label: 'Show the first answer open' },
    {
      name: 'items',
      type: 'array',
      minRows: 1,
      labels: { singular: 'Question', plural: 'Questions' },
      fields: [
        { name: 'question', type: 'text', required: true },
        { name: 'answer', type: 'textarea', required: true, admin: { description: FORMAT_HELP } },
      ],
    },
  ],
}

const ctaCards: Block = {
  slug: 'ctaCards',
  labels: { singular: 'Call-to-action cards', plural: 'Call-to-action cards' },
  fields: [
    {
      name: 'cards',
      type: 'array',
      minRows: 1,
      maxRows: 2,
      labels: { singular: 'Card', plural: 'Cards' },
      fields: [
        { name: 'dark', type: 'checkbox', label: 'Dark card' },
        ...headFields({ lede: false }),
        { name: 'text', type: 'textarea' },
        {
          type: 'row',
          fields: [
            { name: 'buttonLabel', type: 'text', admin: { width: '40%' } },
            { name: 'buttonLink', type: 'text', admin: { width: '60%', description: LINK_HELP } },
          ],
        },
      ],
    },
  ],
}

const pageHero: Block = {
  slug: 'pageHero',
  labels: { singular: 'Page heading', plural: 'Page headings' },
  fields: [
    { name: 'crumb', type: 'text', label: 'Breadcrumb', admin: { description: 'Shown as "Home / …". Leave empty to hide.' } },
    { name: 'heading', type: 'text', required: true },
    { name: 'lede', type: 'textarea', label: 'Intro text', admin: { description: FORMAT_HELP } },
  ],
}

const priceList: Block = {
  slug: 'priceList',
  labels: { singular: 'Full price list', plural: 'Full price lists' },
  fields: [
    {
      name: 'note',
      type: 'textarea',
      label: 'Note under the list',
      admin: { description: 'The list itself comes from Menu & prices. ' + FORMAT_HELP },
    },
  ],
}

const builder: Block = {
  slug: 'builder',
  labels: { singular: 'Build-your-own picker', plural: 'Build-your-own pickers' },
  fields: [
    { name: 'summaryTitle', type: 'text', defaultValue: 'Your booking', label: 'Booking summary title' },
    { name: 'searchPlaceholder', type: 'text', defaultValue: 'Search services, e.g. pedicure', label: 'Search box hint' },
  ],
}

const checkout: Block = {
  slug: 'checkout',
  labels: { singular: 'Cart and checkout', plural: 'Cart and checkout' },
  fields: [
    { name: 'heading', type: 'text', defaultValue: 'Your cart', required: true },
    { name: 'emptyHeading', type: 'text', defaultValue: 'Your cart is empty', label: 'Empty cart: heading' },
    {
      name: 'emptyText',
      type: 'text',
      defaultValue: 'Add services from our menu, or choose a makeup package.',
      label: 'Empty cart: text',
    },
    {
      name: 'confirmText',
      type: 'textarea',
      label: 'After booking: text',
      defaultValue: 'Send this booking to us on WhatsApp to lock in your slot.',
      admin: { description: 'The reply promise from Studio details is added after this.' },
    },
  ],
}

const contact: Block = {
  slug: 'contact',
  labels: { singular: 'Contact details and message form', plural: 'Contact details and message form' },
  fields: [
    { name: 'detailsTitle', type: 'text', defaultValue: 'The studio', label: 'Details panel title' },
    { name: 'formTitle', type: 'text', defaultValue: 'Send us a message', label: 'Form title' },
    { name: 'formHint', type: 'text', defaultValue: 'Ask about a treatment, a makeup look or a home visit', label: 'Message box hint' },
  ],
}

const textSection: Block = {
  slug: 'textSection',
  labels: { singular: 'Text', plural: 'Text' },
  fields: [
    ...headFields({ lede: false, headingRequired: false }),
    {
      name: 'body',
      type: 'textarea',
      required: true,
      admin: { description: 'Leave a blank line between paragraphs. ' + FORMAT_HELP, rows: 10 } as any,
    },
    buttonGroup(),
  ],
}

export const pageBlocks: Block[] = [
  pageHero,
  hero,
  offerBand,
  promise,
  categoryGrid,
  quickPicks,
  packageCards,
  features,
  splitBand,
  visitCards,
  steps,
  gallery,
  faq,
  ctaCards,
  priceList,
  builder,
  checkout,
  contact,
  textSection,
]
