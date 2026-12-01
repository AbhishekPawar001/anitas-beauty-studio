import React from 'react'

/* Light formatting for text written in the admin:
     **bold**   *italic*   [link text](/contact)   line breaks
   and live values: {price:ID} {services} {categories} {fee} {freeAbove}.
   Output is React elements (never raw HTML), so nothing typed in the admin can inject markup.
   Links may only point to site pages (/...), #anchors, https://, mailto: and tel:. */

export type Tokens = {
  prices: Record<string, number>
  services: number
  categories: number
  fee: number
  freeAbove: number
}

const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN')

export function fillTokens(text: string, t: Tokens): string {
  return text.replace(/\{(price:([a-z0-9-]+)|services|categories|fee|freeAbove)\}/g, (m, key: string, id?: string) => {
    if (id) return t.prices[id] != null ? inr(t.prices[id]) : ''
    if (key === 'services') return String(t.services)
    if (key === 'categories') return String(t.categories)
    if (key === 'fee') return inr(t.fee)
    if (key === 'freeAbove') return inr(t.freeAbove)
    return m
  })
}

const SAFE_LINK = /^(\/(?!\/)|#|https:\/\/|mailto:|tel:)/i

export function safeHref(href: string): string | null {
  const h = href.trim()
  return SAFE_LINK.test(h) ? h : null
}

const INLINE = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|\*([^*]+)\*|\n/g

/** Formats one block of text (no paragraphs). */
export function fmt(text: string | null | undefined, t: Tokens): React.ReactNode {
  if (!text) return null
  const s = fillTokens(text, t)
  const out: React.ReactNode[] = []
  let last = 0
  let k = 0
  for (const m of s.matchAll(INLINE)) {
    if (m.index! > last) out.push(s.slice(last, m.index))
    if (m[1] !== undefined) {
      const href = safeHref(m[2])
      const external = href?.startsWith('https://')
      out.push(
        href ? (
          <a key={k++} href={href} {...(external ? { target: '_blank', rel: 'noopener' } : {})}>
            {m[1]}
          </a>
        ) : (
          m[1]
        ),
      )
    } else if (m[3] !== undefined) out.push(<b key={k++}>{m[3]}</b>)
    else if (m[4] !== undefined) out.push(<em key={k++}>{m[4]}</em>)
    else out.push(<br key={k++} />)
    last = m.index! + m[0].length
  }
  if (last < s.length) out.push(s.slice(last))
  return out.length === 1 ? out[0] : <>{out}</>
}

/** Formats text with blank lines between paragraphs into <p> elements. */
export function paragraphs(text: string | null | undefined, t: Tokens, className?: string): React.ReactNode {
  if (!text) return null
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p, i) => (
      <p key={i} className={className}>
        {fmt(p, t)}
      </p>
    ))
}

/** Plain text (tokens filled, formatting marks removed), e.g. for alt text and meta tags. */
export function plain(text: string | null | undefined, t: Tokens): string {
  if (!text) return ''
  return fillTokens(text, t)
    .replace(/\[([^\]]+)\]\([^)\s]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
}
