import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import React from 'react'
import { SiteHeader } from '@/components/client'
import { RenderBlocks } from '@/components/RenderBlocks'
import { SiteFooter } from '@/components/SiteFooter'
import { getPage, getPageSlugs, getSiteData, type SiteData } from '@/lib/content'
import { toImg } from '@/lib/menu'

// Pages are pre-built and refreshed whenever something changes in the admin; every 5 minutes at
// the latest (so offers start and end on time).
export const revalidate = 300
export const dynamicParams = true

type Params = { params: Promise<{ slug?: string[] }> }

const slugOf = (slug?: string[]) => (!slug || slug.length === 0 ? 'home' : slug.length === 1 ? slug[0] : null)
const pathOf = (slug: string) => (slug === 'home' ? '/' : `/${slug}`)

export async function generateStaticParams() {
  const slugs = await getPageSlugs()
  return slugs.map((s) => ({ slug: s === 'home' ? [] : [s] }))
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const slug = slugOf((await params).slug)
  if (!slug) return {}
  const [page, site] = await Promise.all([getPage(slug), getSiteData()])
  if (!page) return {}
  const S = site.settings
  const title = slug === 'home' ? page.title : `${page.title} · ${S.studioName}`
  const description = page.description || S.defaultDescription
  const img = toImg(page.shareImage) ?? S.shareImage
  const og = img?.sizes.og ?? null
  const image = img
    ? { url: og?.url ?? img.url, width: og?.width ?? img.width ?? undefined, height: og?.height ?? img.height ?? undefined, type: og ? 'image/jpeg' : undefined }
    : { url: '/assets/brand/share-image.png', width: 1080, height: 1080, type: 'image/png' }
  return {
    title,
    description,
    alternates: { canonical: pathOf(slug) },
    openGraph: {
      type: 'website',
      siteName: S.studioName,
      title,
      description,
      url: pathOf(slug),
      images: [{ ...image, alt: img?.alt || `${S.studioName} logo` }],
      locale: 'en_IN',
    },
    twitter: { card: 'summary' },
  }
}

function Chrome({ site, path, children }: { site: SiteData; path: string; children: React.ReactNode }) {
  const S = site.settings
  return (
    <>
      <SiteHeader
        nav={S.nav}
        book={S.bookButton}
        studioName={S.studioName}
        lineIds={site.menu.lines.map((l) => l.id)}
        path={path}
        logo={site.brand.logo}
        logoDark={site.brand.logoDark}
      />
      {children}
      <SiteFooter s={S} logoDark={site.brand.logoDark} />
    </>
  )
}

export default async function Page({ params }: Params) {
  const slug = slugOf((await params).slug)
  if (!slug) notFound()
  const [page, site] = await Promise.all([getPage(slug), getSiteData()])
  if (!page) notFound()
  return (
    <Chrome site={site} path={pathOf(slug)}>
      <main>
        <RenderBlocks blocks={page.layout ?? []} site={site} />
      </main>
    </Chrome>
  )
}
