import config from '@payload-config'
import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { getPayload } from 'payload'
import React from 'react'
import { pagePath } from '@/collections/Pages'
import { Chrome } from '@/components/Chrome'
import { LivePreviewListener } from '@/components/LivePreviewListener'
import { RenderBlocks } from '@/components/RenderBlocks'
import { loadSiteData } from '@/lib/site-data'

/* Admin preview of a page, including changes that aren't published yet.

   /preview?page=12        page 12 as last saved in the admin (its draft, if it has one)
   /preview?slug=services  the published "services" page, with the latest prices, offers and details

   Only for signed-in admin users. src/proxy.ts also keeps /preview off the public addresses, and on
   admin.anitasbeautystudio.in it needs the 2-step code like the rest of the admin. Nothing here is
   cached: every request reads the database. */

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Preview', robots: { index: false, follow: false } }

type Props = { searchParams: Promise<{ page?: string; slug?: string }> }

export default async function Preview({ searchParams }: Props) {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user) notFound()

  const { page: pageId, slug } = await searchParams
  let doc: any = null
  if (pageId && /^\d+$/.test(pageId)) {
    doc = await payload.findByID({ collection: 'pages', id: Number(pageId), draft: true, depth: 1, disableErrors: true })
  } else if (!pageId) {
    const { docs } = await payload.find({
      collection: 'pages',
      where: { slug: { equals: slug || 'home' } },
      draft: false,
      depth: 1,
      limit: 1,
    })
    doc = docs[0] ?? null
  }
  if (!doc) notFound()

  const site = await loadSiteData(payload)
  const draft = doc._status === 'draft'

  return (
    <>
      <div
        role="note"
        style={{
          background: draft ? '#7d2d5f' : '#2f5d50',
          color: '#fff',
          font: '500 13px/1.4 Poppins, system-ui, sans-serif',
          padding: '6px 16px',
          textAlign: 'center',
        }}
      >
        {draft
          ? 'Preview of your changes. Visitors see them only after you press Publish.'
          : 'Preview: this is what visitors see right now.'}
      </div>
      <Chrome site={site} path={pagePath(doc.slug)}>
        <main>
          <RenderBlocks blocks={doc.layout ?? []} site={site} />
        </main>
      </Chrome>
      <LivePreviewListener />
    </>
  )
}
