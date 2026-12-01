import React from 'react'
import type { SiteData } from '@/lib/content'
import { SiteHeader } from './client'
import { SiteFooter } from './SiteFooter'

/** Header and footer around a page's sections. Used by the public pages and by the admin preview. */
export function Chrome({ site, path, children }: { site: SiteData; path: string; children: React.ReactNode }) {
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
