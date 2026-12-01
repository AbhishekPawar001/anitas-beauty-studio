import React from 'react'
import { ICONS, type IconName } from '@/lib/icons'
import type { Img, Line } from '@/lib/menu'

/** Responsive <img> for an uploaded photo: WebP sizes in srcset, original as the largest. */
export function Pic({
  img,
  alt,
  width,
  height,
  sizes = '100vw',
  eager = false,
  prefer = 'card',
}: {
  img: Img
  alt?: string
  width?: number
  height?: number
  sizes?: string
  eager?: boolean
  prefer?: 'thumb' | 'card' | 'large'
}) {
  if (!img) return null
  const set: string[] = []
  for (const k of ['thumb', 'card', 'large'] as const) {
    const s = img.sizes[k]
    if (s?.url && s.width) set.push(`${s.url} ${s.width}w`)
  }
  if (img.width) set.push(`${img.url} ${img.width}w`)
  const src = img.sizes[prefer]?.url ?? img.url
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      srcSet={set.length > 1 ? set.join(', ') : undefined}
      sizes={set.length > 1 ? sizes : undefined}
      alt={alt ?? img.alt ?? ''}
      width={width}
      height={height}
      loading={eager ? undefined : 'lazy'}
      fetchPriority={eager ? 'high' : undefined}
      decoding="async"
    />
  )
}

export function Icon({ name, size = 24, stroke = 1.8 }: { name: string; size?: number; stroke?: number }) {
  const body = ICONS[name as IconName] ?? ICONS.check
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: body }}
    />
  )
}

/** A price line as sent to browser components: no image object, just the card-size photo URL. */
export type ClientLine = Line & { img: string | null }

export const toClientLine = (l: Line): ClientLine => ({
  ...l,
  image: null,
  img: l.image ? (l.image.sizes.card?.url ?? l.image.url) : null,
})
