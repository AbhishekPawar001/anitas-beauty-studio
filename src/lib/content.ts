import config from '@payload-config'
import { unstable_cache } from 'next/cache'
import { getPayload } from 'payload'
import { loadSiteData, type SiteData } from './site-data'

export { tokenValues, type Brand, type Link, type Settings, type SiteData } from './site-data'

/* Cached loaders for the public pages. Results live under the "cms" cache tag, which every change in
   the admin expires (src/hooks/revalidate.ts); the 5-minute fallback also picks up offers whose start
   or end time has passed. */

export const getSiteData = unstable_cache(
  async (): Promise<SiteData> => loadSiteData(await getPayload({ config })),
  ['site-data-v2'],
  { tags: ['cms'], revalidate: 300 },
)

export const getPage = (slug: string) =>
  unstable_cache(
    async () => {
      const payload = await getPayload({ config })
      const { docs } = await payload.find({ collection: 'pages', where: { slug: { equals: slug } }, depth: 1, limit: 1, draft: false })
      return (docs[0] as any) ?? null
    },
    ['page-v1', slug],
    { tags: ['cms'], revalidate: 300 },
  )()

export const getPageSlugs = unstable_cache(
  async () => {
    const payload = await getPayload({ config })
    const { docs } = await payload.find({ collection: 'pages', limit: 0, depth: 0, pagination: false })
    return docs.map((d: any) => d.slug as string)
  },
  ['page-slugs-v1'],
  { tags: ['cms'], revalidate: 300 },
)
