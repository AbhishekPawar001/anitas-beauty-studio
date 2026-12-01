import { describe, expect, it } from 'vitest'
import type { Line } from '../src/lib/menu'
import { inr, lineBadge, priceCart, type OfferRule, type PriceContext } from '../src/lib/pricing'

const L = (id: string, price: number, svc: number, cat: number, from = false): Line => ({
  id, svc, cat, catName: `cat${cat}`, item: id, col: null, colIndex: 0, name: id, price, from, image: null,
})
const facial = L('facial-fruit-facial', 1000, 1, 10)
const cleanup = L('facial-fruit-clean-up', 650, 1, 10)
const brows = L('face-eyebrows-threading', 50, 2, 20)
const bridal = L('makeup-bridal-makeup', 14999, 3, 30, true)
const wax = L('wax-full-arms-rica', 600, 4, 40)

const base: OfferRule = {
  id: 'x', title: 'Offer', kind: 'items', discountType: 'percent', value: 0, maxDiscount: null, minSubtotal: null,
  where: 'both', firstVisitOnly: false, startsAt: null, endsAt: null, services: [], categories: [], combo: [],
  buyServices: [], buyCategories: [], get: [], badge: null, banner: null,
}
const offer = (o: Partial<OfferRule>): OfferRule => ({ ...base, ...o })
const NOW = Date.parse('2026-12-01T10:00:00Z')
const ctx = (c: Partial<PriceContext> = {}): PriceContext => ({ where: 'studio', firstVisit: false, now: NOW, homeVisitFee: 99, homeVisitFreeAbove: 999, ...c })

describe('price engine', () => {
  it('no offers: plain totals, travel fee only for small home visits', () => {
    expect(priceCart([facial, brows], [], ctx())).toMatchObject({ subtotal: 1050, discount: 0, fee: 0, total: 1050, hasFrom: false })
    expect(priceCart([cleanup], [], ctx({ where: 'home' }))).toMatchObject({ subtotal: 650, fee: 99, total: 749 })
    expect(priceCart([facial], [], ctx({ where: 'home' }))).toMatchObject({ fee: 0, total: 1000 })
    expect(priceCart([], [], ctx({ where: 'home' }))).toMatchObject({ fee: 0, total: 0 })
    expect(priceCart([bridal], [], ctx()).hasFrom).toBe(true)
  })

  it('category % off and service ₹ off; each service gets only its best discount', () => {
    const r = priceCart(
      [facial, cleanup, wax],
      [
        offer({ id: 'a', title: '20% facials', categories: ['10'], value: 20 }),
        offer({ id: 'b', title: '₹100 off fruit', services: ['1'], discountType: 'amount', value: 100 }),
      ],
      ctx(),
    )
    expect(r.lines.map((l) => [l.line.id, l.discount, l.offer])).toEqual([
      ['facial-fruit-facial', 200, '20% facials'],
      ['facial-fruit-clean-up', 130, '20% facials'],
      ['wax-full-arms-rica', 0, null],
    ])
    expect(r).toMatchObject({ subtotal: 2250, discount: 330, total: 1920 })
  })

  it('discount can push a home visit under the free-travel amount', () => {
    const r = priceCart([facial], [offer({ categories: ['10'], value: 10 })], ctx({ where: 'home' }))
    expect(r).toMatchObject({ afterDiscount: 900, fee: 99, total: 999 })
  })

  it('combo price applies only when every service is booked, and blocks other service discounts', () => {
    const combo = offer({ id: 'c', title: 'Glow combo', kind: 'combo', discountType: 'fixed', value: 1200, combo: [facial.id, wax.id] })
    const pctAll = offer({ id: 'p', title: '10% all facials', categories: ['10'], value: 10 })
    expect(priceCart([facial], [combo], ctx()).discount).toBe(0)
    const r = priceCart([facial, wax, cleanup], [combo, pctAll], ctx())
    expect(r.lines.find((l) => l.line.id === facial.id)?.offer).toBe('Glow combo')
    expect(r.lines.filter((l) => l.offer === 'Glow combo').reduce((a, l) => a + l.discount, 0)).toBe(400)
    expect(r.lines.find((l) => l.line.id === cleanup.id)).toMatchObject({ discount: 65, offer: '10% all facials' })
    expect(r.total).toBe(2250 - 400 - 65)
  })

  it('buy one get one: free eyebrows with any makeup, first visit only', () => {
    const glow = offer({ id: 'g', title: 'First visit glow', kind: 'bundle', value: 100, buyCategories: ['30'], get: [brows.id], firstVisitOnly: true })
    expect(priceCart([bridal, brows], [glow], ctx()).discount).toBe(0)
    const r = priceCart([bridal, brows], [glow], ctx({ firstVisit: true }))
    expect(r.lines.find((l) => l.line.id === brows.id)).toMatchObject({ discount: 50, final: 0 })
    expect(r.applied).toEqual([{ id: 'g', title: 'First visit glow', amount: 50 }])
    expect(priceCart([brows], [glow], ctx({ firstVisit: true })).discount).toBe(0) // nothing to trigger it
  })

  it('a service never triggers its own bundle discount', () => {
    const self = offer({ kind: 'bundle', value: 100, buyServices: ['2'], get: [brows.id] })
    expect(priceCart([brows], [self], ctx()).discount).toBe(0)
  })

  it('whole-booking discount: minimum, cap, visit type, and applied after service discounts', () => {
    const cart = offer({ id: 'w', title: '10% over ₹2000', kind: 'cart', value: 10, minSubtotal: 2000, maxDiscount: 150 })
    expect(priceCart([facial, wax], [cart], ctx()).discount).toBe(0) // 1600 < 2000
    const r = priceCart([facial, wax, cleanup], [cart, offer({ id: 'i', title: 'i', services: ['4'], discountType: 'amount', value: 100 })], ctx())
    // service discount 100, then 10% of (2250-100)=215 capped at 150
    expect(r).toMatchObject({ subtotal: 2250, discount: 250, total: 2000 })
    const homeOnly = offer({ kind: 'cart', discountType: 'amount', value: 50, where: 'home' })
    expect(priceCart([facial], [homeOnly], ctx()).discount).toBe(0)
    expect(priceCart([facial], [homeOnly], ctx({ where: 'home' })).discount).toBe(50)
  })

  it('respects start and end dates', () => {
    const later = offer({ categories: ['10'], value: 50, startsAt: '2026-12-05T00:00:00Z' })
    const ended = offer({ categories: ['10'], value: 50, endsAt: '2026-11-30T00:00:00Z' })
    const running = offer({ categories: ['10'], value: 50, startsAt: '2026-11-30T00:00:00Z', endsAt: '2026-12-02T00:00:00Z' })
    expect(priceCart([facial], [later], ctx()).discount).toBe(0)
    expect(priceCart([facial], [ended], ctx()).discount).toBe(0)
    expect(priceCart([facial], [running], ctx()).discount).toBe(500)
  })

  it('never discounts below zero; 100% makes it free', () => {
    expect(priceCart([brows], [offer({ services: ['2'], discountType: 'amount', value: 500 })], ctx()).total).toBe(0)
    expect(priceCart([wax], [offer({ services: ['4'], value: 100 })], ctx()).total).toBe(0)
  })

  it('badges and rupee formatting', () => {
    expect(lineBadge(facial, [offer({ categories: ['10'], value: 20 })], NOW)).toBe('20% OFF')
    expect(lineBadge(facial, [offer({ categories: ['10'], value: 20, badge: 'Monsoon deal' })], NOW)).toBe('Monsoon deal')
    expect(lineBadge(wax, [offer({ categories: ['10'], value: 20 })], NOW)).toBeNull()
    expect(inr(14999)).toBe('₹14,999')
    expect(inr(100000)).toBe('₹1,00,000')
  })
})
