import type { GlobalConfig } from 'payload'
import { anyone, loggedIn } from '../access'
import { LINK_HELP } from '../fields'
import { afterChangeRefresh } from '../hooks/revalidate'
import { livePreviewOf } from '../lib/preview'

const linkRow = [
  {
    type: 'row' as const,
    fields: [
      { name: 'label', type: 'text' as const, required: true, admin: { width: '40%' } },
      { name: 'link', type: 'text' as const, required: true, admin: { width: '60%', description: LINK_HELP } },
    ],
  },
]

/** Studio-wide details used on every page: contact, booking rules, header, footer and sharing. */
export const Settings: GlobalConfig = {
  slug: 'settings',
  label: 'Studio details',
  admin: { group: 'Website', livePreview: livePreviewOf('home') },
  versions: { max: 25 },
  access: { read: anyone, update: loggedIn },
  fields: [
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Contact',
          fields: [
            { name: 'studioName', type: 'text', required: true, defaultValue: "Anita's Beauty Studio" },
            {
              type: 'row',
              fields: [
                {
                  name: 'whatsapp',
                  type: 'text',
                  required: true,
                  label: 'WhatsApp number for bookings',
                  admin: { width: '50%', description: 'Country code and number, digits only, e.g. 919891670644.' },
                  validate: (v: string | null | undefined) =>
                    typeof v === 'string' && /^91[6-9]\d{9}$/.test(v) ? true : 'Write 91 followed by the 10-digit mobile number, digits only.',
                },
                {
                  name: 'phoneDisplay',
                  type: 'text',
                  required: true,
                  label: 'Phone number as shown',
                  admin: { width: '50%', description: 'e.g. +91 98916 70644' },
                },
              ],
            },
            { name: 'address', type: 'text', required: true },
            { name: 'mapsLink', type: 'text', label: 'Google Maps link' },
            { name: 'hours', type: 'text', required: true, label: 'Opening hours', defaultValue: 'Mon–Sun, 9:00 AM – 8:00 PM' },
            {
              name: 'replyPromise',
              type: 'text',
              label: 'Reply promise',
              defaultValue: 'We reply within 30 minutes during opening hours',
              admin: { description: 'Shown after a booking is placed.' },
            },
          ],
        },
        {
          label: 'Home visits & slots',
          fields: [
            {
              type: 'row',
              fields: [
                { name: 'homeVisitFee', type: 'number', required: true, min: 0, defaultValue: 99, label: 'Home visit travel fee (₹)', admin: { width: '50%' } },
                {
                  name: 'homeVisitFreeAbove',
                  type: 'number',
                  required: true,
                  min: 0,
                  defaultValue: 999,
                  label: 'No travel fee from (₹)',
                  admin: { width: '50%', description: 'Booking total after discounts.' },
                },
              ],
            },
            {
              type: 'row',
              fields: [
                { name: 'homeVisitHours', type: 'text', label: 'Home visit hours', defaultValue: '8 AM – 8 PM', admin: { width: '50%' } },
                { name: 'homeVisitArea', type: 'text', label: 'Home visit area', defaultValue: 'within 8 km of the studio', admin: { width: '50%' } },
              ],
            },
            {
              name: 'slots',
              type: 'array',
              label: 'Start times offered in the cart',
              minRows: 1,
              labels: { singular: 'Start time', plural: 'Start times' },
              fields: [
                {
                  name: 'time',
                  type: 'text',
                  required: true,
                  admin: { description: '24-hour time, e.g. 09:00 or 16:30' },
                  validate: (v: string | null | undefined) =>
                    typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? true : 'Use 24-hour time like 09:00 or 16:30.',
                },
              ],
            },
            {
              type: 'row',
              fields: [
                { name: 'noticeHours', type: 'number', required: true, min: 0, defaultValue: 2, label: 'Same-day notice (hours)', admin: { width: '50%' } },
                { name: 'bookingDays', type: 'number', required: true, min: 1, max: 60, defaultValue: 7, label: 'Days shown for booking', admin: { width: '50%' } },
              ],
            },
          ],
        },
        {
          label: 'Header & footer',
          fields: [
            { name: 'nav', type: 'array', label: 'Menu links', labels: { singular: 'Link', plural: 'Links' }, fields: linkRow },
            {
              name: 'bookButton',
              type: 'group',
              label: 'Header button',
              fields: linkRow[0].fields.map((f) => ({ ...f, required: false })),
            },
            { name: 'footerBlurb', type: 'textarea', label: 'Footer text under the logo' },
            { name: 'footerLinks', type: 'array', label: 'Footer "Book" links', labels: { singular: 'Link', plural: 'Links' }, fields: linkRow },
            {
              name: 'footerHours',
              type: 'array',
              label: 'Footer "Open" lines',
              labels: { singular: 'Line', plural: 'Lines' },
              fields: [{ name: 'text', type: 'text', required: true }],
            },
            {
              name: 'socialLinks',
              type: 'array',
              label: 'Social links (bottom of the footer)',
              labels: { singular: 'Link', plural: 'Links' },
              admin: { description: 'Leave the link empty to show plain text.' },
              fields: [
                {
                  type: 'row',
                  fields: [
                    { name: 'label', type: 'text', required: true, admin: { width: '40%' } },
                    { name: 'link', type: 'text', admin: { width: '60%' } },
                  ],
                },
              ],
            },
          ],
        },
        {
          label: 'Google & sharing',
          fields: [
            {
              name: 'defaultDescription',
              type: 'textarea',
              label: 'Default description',
              admin: { description: 'Used for pages without their own short description.' },
            },
            {
              name: 'shareImage',
              type: 'upload',
              relationTo: 'media',
              label: 'Link preview image',
              admin: { description: 'Shown when a page is shared on WhatsApp. Square, at least 600×600. Without one, the logo is used.' },
            },
          ],
        },
      ],
    },
  ],
  hooks: { afterChange: [afterChangeRefresh] },
}
