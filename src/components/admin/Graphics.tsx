import type { Payload } from 'payload'
import React from 'react'
import { loadBrand } from '@/lib/site-data'

/* The studio's own logo and icon in the admin (login page, and the top of the menu) instead of
   Payload's. They follow Website → Logo & icons. The admin's light/dark theme picks the logo version. */

export async function AdminLogo({ payload }: { payload: Payload }) {
  const brand = await loadBrand(payload)
  return (
    <span className="abs-logo">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="abs-logo__light" src={brand.logo} alt="Anita's Beauty Studio" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="abs-logo__dark" src={brand.logoDark} alt="" aria-hidden="true" />
    </span>
  )
}

export async function AdminIcon({ payload }: { payload: Payload }) {
  const brand = await loadBrand(payload)
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="abs-icon" src={brand.iconSvg ?? brand.icon192} alt="Anita's admin" width={24} height={24} />
}
