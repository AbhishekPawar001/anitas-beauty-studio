import type { Field } from 'payload'
import { ICON_OPTIONS } from './lib/icons'

/** Help text shown under the text boxes that support light formatting. */
export const FORMAT_HELP =
  'Formatting: **bold**, *italic*, [link text](/contact). Live values: {price:CODE} (codes are listed on each service), {fee} travel fee, {freeAbove} free-travel amount.'

export const LINK_HELP = 'A page such as /services, /packages#makeup-bridal-makeup or /contact, or a full https:// link.'

/** Small label + heading (+ optional intro) used at the top of most sections. */
export const headFields = ({ lede = true, headingRequired = true } = {}): Field[] => [
  { name: 'eyebrow', type: 'text', label: 'Small label above the heading' },
  { name: 'heading', type: 'text', required: headingRequired },
  ...(lede ? [{ name: 'lede', type: 'textarea', label: 'Intro text', admin: { description: FORMAT_HELP } } as Field] : []),
]

/** One optional button (label + link). Leaving the label empty hides it. */
export const buttonGroup = (name = 'button', label = 'Button'): Field => ({
  name,
  type: 'group',
  label,
  admin: { description: 'Leave the label empty to hide the button.' },
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'label', type: 'text', admin: { width: '40%' } },
        { name: 'link', type: 'text', admin: { width: '60%', description: LINK_HELP } },
      ],
    },
  ],
})

/** A list of buttons with a style each. */
export const buttonsField = (maxRows = 2): Field => ({
  name: 'buttons',
  type: 'array',
  maxRows,
  labels: { singular: 'Button', plural: 'Buttons' },
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'label', type: 'text', required: true, admin: { width: '35%' } },
        { name: 'link', type: 'text', required: true, admin: { width: '40%', description: LINK_HELP } },
        {
          name: 'style',
          type: 'select',
          defaultValue: 'primary',
          required: true,
          options: [
            { label: 'Filled', value: 'primary' },
            { label: 'Outline', value: 'ghost' },
          ],
          admin: { width: '25%' },
        },
      ],
    },
  ],
})

/** Pick services for a section. Two-column categories (facials, threading, waxing) need the column too. */
export const servicePicks = (name: string, label: string, opts: { maxRows?: number; minRows?: number; description?: string } = {}): Field => ({
  name,
  label,
  type: 'array',
  maxRows: opts.maxRows,
  minRows: opts.minRows,
  labels: { singular: 'Service', plural: 'Services' },
  admin: { description: opts.description },
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'service', type: 'relationship', relationTo: 'services', required: true, maxDepth: 0, admin: { width: '62%' } },
        {
          name: 'col',
          label: 'Which price',
          type: 'select',
          defaultValue: '1',
          required: true,
          options: [
            { label: 'First (or only) price', value: '1' },
            { label: 'Second-column price', value: '2' },
          ],
          admin: { width: '38%', description: 'Second column = Facial, Wax or Rica.' },
        },
      ],
    },
  ],
})

export const iconField: Field = {
  name: 'icon',
  type: 'select',
  required: true,
  defaultValue: 'check',
  options: ICON_OPTIONS,
  admin: { width: '30%' },
}
