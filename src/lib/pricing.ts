import type { Line, Menu } from './menu'
import { resolvePick } from './menu'

/* The price engine. Used in the browser (cart, build page) and again on the server when a booking
   is saved, so the inbox never trusts prices sent by the browser.

   Order in which offers are used (also explained in the admin):
   1. Combos: when every service of a combo is in the booking, those services get the combo price.
   2. Buy one, get another: when a "buy" service/category is in the booking, the "get" services
      are discounted (100% = free). A service never triggers its own discount.
   3. Every other service gets its single best service/category discount.
   4. The best whole-booking discount applies to what is left.
   A service used by a combo or bundle gets no further service discount. Amounts are whole rupees. */

export type OfferRule = {
  id: string
  title: string
  kind: 'items' | 'cart' | 'combo' | 'bundle'
  discountType: 'percent' | 'amount' | 'fixed'
  value: number
  maxDiscount: number | null
  minSubtotal: number | null
  where: 'both' | 'studio' | 'home'
  firstVisitOnly: boolean
  startsAt: string | null
  endsAt: string | null
  services: string[]
  categories: string[]
  combo: string[]
  buyServices: string[]
  buyCategories: string[]
  get: string[]
  badge: string | null
  banner: { text: string; smallPrint: string; buttonLabel: string; buttonLink: string } | null
}

export type PriceContext = {
  where: 'studio' | 'home'
  firstVisit: boolean
  now: number
  homeVisitFee: number
  homeVisitFreeAbove: number
}

export type PricedLine = { line: Line; discount: number; final: number; offer: string | null }

export type Priced = {
  lines: PricedLine[]
  subtotal: number
  discount: number
  afterDiscount: number
  fee: number
  total: number
  hasFrom: boolean
  applied: { id: string; title: string; amount: number }[]
}

const ids = (v: any): string[] => (Array.isArray(v) ? v.map((x) => String(x && typeof x === 'object' ? x.id : x)) : [])

/** Converts offer documents from the database into rules, resolving service picks to line ids. */
export function toOfferRules(docs: any[], menu: Menu): OfferRule[] {
  const picks = (arr: any) =>
    (Array.isArray(arr) ? arr : [])
      .map((p) => resolvePick(menu, p)?.id)
      .filter((x): x is string => Boolean(x))
  return docs
    .filter((d) => d.active)
    .map((d) => ({
      id: String(d.id),
      title: d.title,
      kind: d.kind,
      discountType: d.discountType,
      value: Number(d.value) || 0,
      maxDiscount: typeof d.maxDiscount === 'number' ? d.maxDiscount : null,
      minSubtotal: typeof d.minSubtotal === 'number' ? d.minSubtotal : null,
      where: d.where ?? 'both',
      firstVisitOnly: Boolean(d.firstVisitOnly),
      startsAt: d.startsAt ?? null,
      endsAt: d.endsAt ?? null,
      services: ids(d.services),
      categories: ids(d.categories),
      combo: picks(d.comboItems),
      buyServices: ids(d.buyServices),
      buyCategories: ids(d.buyCategories),
      get: picks(d.getItems),
      badge: d.badge || null,
      banner: d.showInBanner
        ? { text: d.bannerText ?? '', smallPrint: d.bannerSmallPrint ?? '', buttonLabel: d.bannerButtonLabel ?? '', buttonLink: d.bannerButtonLink ?? '' }
        : null,
    }))
}

export const isLive = (o: OfferRule, now: number) =>
  (!o.startsAt || Date.parse(o.startsAt) <= now) && (!o.endsAt || Date.parse(o.endsAt) > now)

const pct = (amount: number, percent: number) => Math.round((amount * percent) / 100)

/** Discount an offer gives on `amount` (one service, or a group for combos/whole booking). */
function offAmount(o: OfferRule, amount: number): number {
  let d = 0
  if (o.discountType === 'percent') d = pct(amount, Math.min(100, o.value))
  else if (o.discountType === 'amount') d = Math.round(o.value)
  else if (o.discountType === 'fixed') d = amount - Math.round(o.value)
  return Math.max(0, Math.min(amount, d))
}

/** Splits `total` across lines in proportion to their prices (whole rupees, remainder on the last). */
function spread(lines: Line[], total: number): number[] {
  const sum = lines.reduce((a, l) => a + l.price, 0) || 1
  const parts = lines.map((l) => Math.floor((total * l.price) / sum))
  parts[parts.length - 1] += total - parts.reduce((a, b) => a + b, 0)
  return parts
}

export function priceCart(cart: Line[], offers: OfferRule[], ctx: PriceContext): Priced {
  const subtotal = cart.reduce((a, l) => a + l.price, 0)
  const ok = offers.filter(
    (o) =>
      isLive(o, ctx.now) &&
      (o.where === 'both' || o.where === ctx.where) &&
      (!o.firstVisitOnly || ctx.firstVisit) &&
      (o.minSubtotal == null || subtotal >= o.minSubtotal),
  )
  const disc = new Map<string, { amount: number; offer: string }>()
  const used = new Set<string>()
  const applied = new Map<string, { id: string; title: string; amount: number }>()
  const credit = (o: OfferRule, amount: number) => {
    if (amount <= 0) return
    const a = applied.get(o.id) ?? { id: o.id, title: o.title, amount: 0 }
    a.amount += amount
    applied.set(o.id, a)
  }
  const capLeft = (o: OfferRule) => (o.maxDiscount == null ? Infinity : o.maxDiscount - (applied.get(o.id)?.amount ?? 0))
  const inCart = new Map(cart.map((l) => [l.id, l]))

  // 1. Combos, biggest saving first.
  const combos = ok
    .filter((o) => o.kind === 'combo' && o.combo.length >= 2)
    .map((o) => {
      const lines = o.combo.map((id) => inCart.get(id)).filter((l): l is Line => Boolean(l))
      const complete = lines.length === new Set(o.combo).size
      const saving = complete ? Math.min(offAmount(o, lines.reduce((a, l) => a + l.price, 0)), capLeft(o)) : 0
      return { o, lines, saving }
    })
    .filter((c) => c.saving > 0)
    .sort((a, b) => b.saving - a.saving)
  for (const c of combos) {
    if (c.lines.some((l) => used.has(l.id))) continue
    spread(c.lines, c.saving).forEach((amount, i) => {
      disc.set(c.lines[i].id, { amount, offer: c.o.title })
      used.add(c.lines[i].id)
    })
    credit(c.o, c.saving)
  }

  // 2. Buy one, get another.
  for (const o of ok.filter((x) => x.kind === 'bundle')) {
    for (const getId of o.get) {
      const target = inCart.get(getId)
      if (!target || used.has(target.id)) continue
      const triggered = cart.some(
        (l) => l.id !== target.id && (o.buyServices.includes(String(l.svc)) || o.buyCategories.includes(String(l.cat))),
      )
      if (!triggered) continue
      const amount = Math.min(offAmount(o, target.price), capLeft(o))
      if (amount <= 0) continue
      disc.set(target.id, { amount, offer: o.title })
      used.add(target.id)
      credit(o, amount)
    }
  }

  // 3. Best single service/category discount for every other service.
  const itemOffers = ok.filter((o) => o.kind === 'items')
  for (const l of cart) {
    if (used.has(l.id)) continue
    let best: { o: OfferRule; amount: number } | null = null
    for (const o of itemOffers) {
      if (!o.services.includes(String(l.svc)) && !o.categories.includes(String(l.cat))) continue
      const amount = Math.min(offAmount(o, l.price), capLeft(o))
      if (amount > (best?.amount ?? 0)) best = { o, amount }
    }
    if (best) {
      disc.set(l.id, { amount: best.amount, offer: best.o.title })
      credit(best.o, best.amount)
    }
  }

  const lines: PricedLine[] = cart.map((l) => {
    const d = disc.get(l.id)
    return { line: l, discount: d?.amount ?? 0, final: l.price - (d?.amount ?? 0), offer: d?.offer ?? null }
  })
  let discount = lines.reduce((a, l) => a + l.discount, 0)

  // 4. Best whole-booking discount on what is left.
  const remaining = subtotal - discount
  let bestCart: { o: OfferRule; amount: number } | null = null
  for (const o of ok.filter((x) => x.kind === 'cart')) {
    const amount = Math.min(offAmount(o, remaining), capLeft(o))
    if (amount > (bestCart?.amount ?? 0)) bestCart = { o, amount }
  }
  if (bestCart) {
    credit(bestCart.o, bestCart.amount)
    discount += bestCart.amount
  }

  const afterDiscount = subtotal - discount
  const fee = ctx.where === 'home' && cart.length > 0 && afterDiscount < ctx.homeVisitFreeAbove ? ctx.homeVisitFee : 0
  return {
    lines,
    subtotal,
    discount,
    afterDiscount,
    fee,
    total: afterDiscount + fee,
    hasFrom: cart.some((l) => l.from),
    applied: [...applied.values()].filter((a) => a.amount > 0),
  }
}

/** Short label for a service card when an unconditional service/category offer applies to it. */
export function lineBadge(line: Line, offers: OfferRule[], now: number): string | null {
  for (const o of offers) {
    if (o.kind !== 'items' || !isLive(o, now)) continue
    if (!o.services.includes(String(line.svc)) && !o.categories.includes(String(line.cat))) continue
    if (o.badge) return o.badge
    if (o.discountType === 'percent') return `${o.value}% OFF`
    if (o.discountType === 'amount') return `₹${o.value} OFF`
  }
  return null
}

/** Whether any live offer needs the customer to say it's their first visit. */
export const hasFirstVisitOffer = (offers: OfferRule[], now: number) => offers.some((o) => o.firstVisitOnly && isLive(o, now))

export const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN')
export const priceText = (l: Pick<Line, 'price' | 'from'>) => (l.from ? 'from ' : '') + inr(l.price)
