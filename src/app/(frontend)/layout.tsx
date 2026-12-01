import type { Metadata, Viewport } from 'next'
import React from 'react'
import { Toast } from '@/components/client'
import { getSiteData } from '@/lib/content'
import './site.css'
import './extra.css'

// Icons come from Website → Logo & icons (falling back to the original files in public\assets).
export async function generateMetadata(): Promise<Metadata> {
  const { brand } = await getSiteData()
  // The original design also has favicon.ico and an SVG icon; an uploaded icon replaces them all.
  const original = Boolean(brand.iconSvg)
  const icon: NonNullable<Metadata['icons']> = {
    icon: [
      ...(original ? [{ url: '/favicon.ico', sizes: '32x32' }, { url: brand.iconSvg!, type: 'image/svg+xml' }] : []),
      { url: brand.icon32, type: 'image/png', sizes: '32x32' },
    ],
    apple: brand.icon180,
  }
  return {
    metadataBase: new URL(process.env.SITE_URL || 'https://anitasbeautystudio.in'),
    icons: icon,
    manifest: '/manifest.webmanifest',
  }
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' }

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,500;0,600;0,700;1,400&family=Poppins:wght@400;500;600;700&display=swap"
        />
      </head>
      <body>
        {children}
        <Toast />
      </body>
    </html>
  )
}
