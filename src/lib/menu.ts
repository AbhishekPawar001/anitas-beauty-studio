import { slugify } from './slug'

/* Turns categories + services from the database into the bookable price list the website uses.
   A "line" is one bookable price. Its id is stable and matches the old static site:
   "<service code>" for single-price rows, "<service code>-<column code>" for two-column rows,
   e.g. "wax-full-legs-rica". Carts, quick picks and {price:...} tokens all use these ids. */

export type Img = {
  url: string
  width: number | null
  height: number | null
  alt: string
  sizes: Partial<Record<'thumb' | 'card' | 'large' | 'og', { url: string; width: number | null; height: number | null }>>
} | null

export type Line = {
  id: string
  svc: number | string
  cat: number | string
  catName: string
  item: string
  col: string | null
  colIndex: number
  name: string
  price: number
  from: boolean
  image: Img
}

export type MenuCategory = {
  id: number | string
  name: string
  code: string
  anchor: string
  blurb: string
  image: Img
  columns: string[]
  rows: { svc: number | string; item: string; lines: (Line | null)[] }[]
  lines: Line[]
}

export type Menu = { categories: MenuCategory[]; lines: Line[] }

export function toImg(m: any): Img {
  if (!m || typeof m !== 'object' || !m.url) return null
  const sizes: any = {}
  for (const [k, v] of Object.entries<any>(m.sizes ?? {})) if (v?.url) sizes[k] = { url: v.url, width: v.width ?? null, height: v.height ?? null }
  return { url: m.url, width: m.width ?? null, height: m.height ?? null, alt: m.alt ?? '', sizes }
}

const idOf = (v: any) => (v && typeof v === 'object' ? v.id : v)

/** categories and services must already be sorted in website order (by `_order`). */
export function buildMenu(categories: any[], services: any[]): Menu {
  const out: MenuCategory[] = []
  const all: Line[] = []
  for (const c of categories) {
    if (c.hidden) continue
    const cols: { label: string; code: string }[] = (c.columns ?? []).map((x: any) => ({ label: x.label, code: x.code || slugify(x.label) }))
    const catImg = toImg(c.image)
    const cat: MenuCategory = {
      id: c.id,
      name: c.name,
      code: c.code,
      anchor: 'c-' + slugify(c.name),
      blurb: c.blurb ?? '',
      image: catImg,
      columns: cols.map((x) => x.label),
      rows: [],
      lines: [],
    }
    for (const s of services) {
      if (s.hidden || String(idOf(s.category)) !== String(c.id)) continue
      const prices = cols.length ? cols.map((_, i) => (i === 0 ? s.price : s.price2)) : [s.price ?? s.price2]
      const rowLines = prices.map((price, i) => {
        if (typeof price !== 'number') return null
        const col = cols[i] ?? null
        const line: Line = {
          id: col ? `${s.code}-${col.code}` : s.code,
          svc: s.id,
          cat: c.id,
          catName: c.name,
          item: s.name,
          col: col?.label ?? null,
          colIndex: i,
          name: col ? (c.nameFormat || '{item} {col}').replace('{item}', s.name).replace('{col}', col.label) : s.name,
          price,
          from: Boolean(s.startingPrice),
          image: toImg(s.image) ?? catImg,
        }
        return line
      })
      if (!rowLines.some(Boolean)) continue
      cat.rows.push({ svc: s.id, item: s.name, lines: rowLines })
      for (const l of rowLines) if (l) cat.lines.push(l)
    }
    if (!cat.lines.length) continue
    out.push(cat)
    all.push(...cat.lines)
  }
  return { categories: out, lines: all }
}

/** Resolve a {service, col} pick from the admin to a line (falls back to the other column if that one has no price). */
export function resolvePick(menu: Menu, pick: { service?: any; col?: string | null } | null | undefined): Line | null {
  if (!pick?.service) return null
  const svc = String(idOf(pick.service))
  const candidates = menu.lines.filter((l) => String(l.svc) === svc)
  if (!candidates.length) return null
  const want = pick.col === '2' ? 1 : 0
  return candidates.find((l) => l.colIndex === want) ?? candidates[0]
}
