import type { LivePreviewConfig, PayloadRequest } from 'payload'
import { slugify } from './slug'
import { hostOf } from './twoStep'

/* Where the admin's live preview (the panel beside the editor) points for each kind of content.
   The preview page itself is src/app/(frontend)/preview/page.tsx. */

const breakpoints: LivePreviewConfig['breakpoints'] = [
  { name: 'phone', label: 'Phone', width: 390, height: 844 },
  { name: 'tablet', label: 'Tablet', width: 820, height: 1180 },
  { name: 'laptop', label: 'Laptop', width: 1366, height: 768 },
]

/** Same anchor the price list gives each category (src/lib/menu.ts). */
const categoryAnchor = (name: string) => 'c-' + slugify(name)

const bySlug = (slug: string, anchor?: string | null) => `/preview?slug=${slug}${anchor ? '#' + anchor : ''}`

/** A page: its latest saved draft, refreshed after every autosave (about a second after you stop typing). */
export const pagesLivePreview: LivePreviewConfig = {
  breakpoints,
  openByDefault: true,
  url: ({ data }) => (data?.id ? `/preview?page=${data.id}` : null),
}

/** Menu, offers and studio details: the page where the change shows, refreshed after each Save. */
export const livePreviewOf = (target: 'home' | 'services' | 'category' | 'service'): LivePreviewConfig => ({
  breakpoints,
  url: async ({ data, req }) => {
    if (target === 'home') return bySlug('home')
    if (target === 'services') return bySlug('services')
    if (target === 'category') return bySlug('services', data?.name ? categoryAnchor(data.name) : null)
    // A service: jump to its category on the price list.
    const id = typeof data?.category === 'object' ? data.category?.id : data?.category
    if (!id) return bySlug('services')
    const category = await req.payload
      .findByID({ collection: 'categories', id, depth: 0, disableErrors: true, req })
      .catch(() => null)
    return bySlug('services', category?.name ? categoryAnchor(category.name) : null)
  },
})

/** Absolute address of a page's preview, for the "Preview" button (opens in a new tab). */
export function previewButtonURL(doc: { id?: number | string } | null | undefined, req: PayloadRequest): string | null {
  if (!doc?.id) return null
  const host = hostOf(req.headers)
  if (!host) return null
  const local = host === 'localhost' || host === '127.0.0.1'
  const port = local ? (req.headers.get('host') || '').match(/:\d+$/)?.[0] ?? '' : ''
  return `${local ? 'http' : 'https'}://${host}${port}/preview?page=${doc.id}`
}
