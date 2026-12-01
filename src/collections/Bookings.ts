import type { CollectionConfig, Field } from 'payload'
import { loggedIn } from '../access'
import { submitBooking, submitMessage } from '../endpoints/inbox'

const ro = (field: Field): Field => ({ ...field, admin: { ...(field as any).admin, readOnly: true } }) as Field

/** Booking requests and contact messages sent from the website. Visitors can't read or write this
    collection through the API; the website saves into it through its own checked endpoints
    (src/endpoints/inbox.ts). Prices here are recalculated on the server, not copied from the browser. */
export const Bookings: CollectionConfig = {
  slug: 'bookings',
  labels: { singular: 'Booking or message', plural: 'Bookings & messages' },
  admin: {
    useAsTitle: 'ref',
    defaultColumns: ['ref', 'status', 'name', 'phone', 'when', 'total', 'createdAt'],
    group: 'Inbox',
    listSearchableFields: ['ref', 'name', 'phone'],
    description:
      'Every booking request and message sent from the website. The customer also sends it to you on WhatsApp; this is your record. Update the status as you go.',
  },
  defaultSort: '-createdAt',
  access: { read: loggedIn, create: () => false, update: loggedIn, delete: loggedIn },
  endpoints: [submitBooking, submitMessage],
  fields: [
    {
      type: 'row',
      fields: [
        ro({ name: 'ref', type: 'text', label: 'Reference', index: true, admin: { width: '34%' } }),
        ro({
          name: 'type',
          type: 'select',
          required: true,
          defaultValue: 'booking',
          options: [
            { label: 'Booking', value: 'booking' },
            { label: 'Message', value: 'message' },
          ],
          admin: { width: '33%' },
        }),
      ],
    },
    {
      type: 'row',
      fields: [
        ro({ name: 'name', type: 'text', admin: { width: '50%' } }),
        ro({ name: 'phone', type: 'text', index: true, admin: { width: '50%' } }),
      ],
    },
    ro({ name: 'message', type: 'textarea', admin: { condition: (d) => d?.type === 'message' } }),
    {
      type: 'collapsible',
      label: 'Booking',
      admin: { condition: (d) => d?.type === 'booking' },
      fields: [
        {
          type: 'row',
          fields: [
            ro({ name: 'when', type: 'text', label: 'Date and time', admin: { width: '50%' } }),
            ro({ name: 'date', type: 'text', label: 'Date (YYYY-MM-DD)', admin: { width: '25%' } }),
            ro({ name: 'time', type: 'text', label: 'Start (HH:MM)', admin: { width: '25%' } }),
          ],
        },
        {
          type: 'row',
          fields: [
            ro({
              name: 'where',
              type: 'select',
              options: [
                { label: 'At the studio', value: 'studio' },
                { label: 'At home', value: 'home' },
              ],
              admin: { width: '50%' },
            }),
            ro({
              name: 'payment',
              type: 'select',
              options: [
                { label: 'Pay online (send link)', value: 'online' },
                { label: 'Pay after the service', value: 'later' },
              ],
              admin: { width: '50%' },
            }),
          ],
        },
        ro({ name: 'address', type: 'textarea', label: 'Home address', admin: { condition: (d) => d?.where === 'home' } }),
        ro({
          name: 'items',
          type: 'array',
          label: 'Services',
          fields: [
            {
              type: 'row',
              fields: [
                { name: 'name', type: 'text', admin: { width: '40%' } },
                { name: 'price', type: 'number', label: 'Price', admin: { width: '20%' } },
                { name: 'discount', type: 'number', label: 'Discount', admin: { width: '20%' } },
                { name: 'from', type: 'checkbox', label: 'Starting price', admin: { width: '20%' } },
              ],
            },
            { name: 'line', type: 'text', label: 'Code', admin: { hidden: true } },
          ],
        }),
        {
          type: 'row',
          fields: [
            ro({ name: 'subtotal', type: 'number', label: 'Services (₹)', admin: { width: '25%' } }),
            ro({ name: 'discount', type: 'number', label: 'Discounts (₹)', admin: { width: '25%' } }),
            ro({ name: 'fee', type: 'number', label: 'Travel fee (₹)', admin: { width: '25%' } }),
            ro({ name: 'total', type: 'number', label: 'Total (₹)', admin: { width: '25%' } }),
          ],
        },
        ro({ name: 'hasFrom', type: 'checkbox', label: 'Includes starting prices (final price to confirm)' }),
        ro({ name: 'offers', type: 'textarea', label: 'Offers applied' }),
        ro({ name: 'notes', type: 'textarea', label: "Customer's notes" }),
      ],
    },

    // Sidebar
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'new',
      options: [
        { label: 'New', value: 'new' },
        { label: 'Confirmed', value: 'confirmed' },
        { label: 'Completed', value: 'completed' },
        { label: 'Cancelled', value: 'cancelled' },
        { label: 'Spam', value: 'spam' },
      ],
      admin: { position: 'sidebar' },
    },
    ro({ name: 'firstVisit', type: 'checkbox', label: 'Says this is their first visit', admin: { position: 'sidebar' } }),
    ro({
      name: 'bookedBefore',
      type: 'checkbox',
      label: 'This phone number has booked before',
      admin: { position: 'sidebar' },
    }),
    { name: 'staffNotes', type: 'textarea', label: 'Private notes', admin: { position: 'sidebar' } },
    ro({ name: 'clientId', type: 'text', label: 'Sender fingerprint', admin: { position: 'sidebar', description: 'Anonymised; used only to block spam.' } }),
  ],
}
