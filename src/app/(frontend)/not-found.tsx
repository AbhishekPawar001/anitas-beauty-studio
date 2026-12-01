import React from 'react'
import { SiteHeader } from '@/components/client'
import { SiteFooter } from '@/components/SiteFooter'
import { getSiteData } from '@/lib/content'

export default async function NotFound() {
  const site = await getSiteData()
  const S = site.settings
  return (
    <>
      <SiteHeader
        nav={S.nav}
        book={S.bookButton}
        studioName={S.studioName}
        lineIds={site.menu.lines.map((l) => l.id)}
        path=""
        logo={site.brand.logo}
        logoDark={site.brand.logoDark}
      />
      <main>
        <section className="page-hero">
          <div className="wrap not-found">
            <h1>Page not found</h1>
            <p className="lede">This page doesn&apos;t exist, or it has moved.</p>
            <div className="hero-actions" style={{ justifyContent: 'center' }}>
              <a className="btn btn-primary" href="/">
                Home
              </a>
              <a className="btn btn-ghost" href="/services">
                Services &amp; prices
              </a>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter s={S} logoDark={site.brand.logoDark} />
    </>
  )
}
