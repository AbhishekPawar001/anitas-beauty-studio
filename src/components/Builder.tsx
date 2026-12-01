'use client'
import React, { useState } from 'react'
import { inr, priceCart, priceText, type OfferRule } from '@/lib/pricing'
import { cartActions, toast, useCartIds } from './cart-store'
import { BodyClass } from './client'
import type { ClientLine } from './ui'

/** "Build your own booking": search and browse the whole menu, tap + to add, summary on the side. */
export function Builder({
  lines,
  categories,
  offers,
  fee,
  freeAbove,
  summaryTitle,
  searchPlaceholder,
  style,
}: {
  lines: ClientLine[]
  categories: string[]
  offers: OfferRule[]
  fee: number
  freeAbove: number
  summaryTitle: string
  searchPlaceholder: string
  style?: React.CSSProperties
}) {
  const [cat, setCat] = useState('All')
  const [query, setQuery] = useState('')
  const ids = useCartIds()
  const byId = new Map(lines.map((l) => [l.id, l]))
  const chosen = ids.map((id) => byId.get(id)).filter((l): l is ClientLine => Boolean(l))
  const t = priceCart(chosen, offers, { where: 'studio', firstVisit: false, now: Date.now(), homeVisitFee: fee, homeVisitFreeAbove: freeAbove })
  const q = query.trim().toLowerCase()
  const svcs = lines.filter((s) => (cat === 'All' || s.catName === cat) && (!q || `${s.name} ${s.catName}`.toLowerCase().includes(q)))
  const toggle = (s: ClientLine) => {
    if (ids.includes(s.id)) cartActions.remove(s.id)
    else {
      cartActions.add(s.id)
      toast(`${s.name} added to cart`, true)
    }
  }
  const n = chosen.length
  const total = (t.hasFrom ? 'from ' : '') + inr(t.afterDiscount)

  return (
    <>
      <BodyClass name="has-bar" />
      <section className="section" style={style}>
        <div className="wrap builder">
          <div className="catalog">
            <div className="search">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                id="q"
                type="search"
                placeholder={searchPlaceholder}
                autoComplete="off"
                aria-label="Search services"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="tabs" id="cats" role="group" aria-label="Service categories">
              {['All', ...categories].map((c) => (
                <button key={c} type="button" className="tab" aria-pressed={c === cat} onClick={() => setCat(c)}>
                  {c}
                </button>
              ))}
            </div>
            <div className="svc-list" id="svc-list">
              {svcs.length === 0 ? (
                <p className="empty-note">No services match &quot;{query.trim()}&quot;. Try another word.</p>
              ) : (
                svcs.map((s) => {
                  const on = ids.includes(s.id)
                  return (
                    <div className={`svc${on ? ' in' : ''}`} key={s.id}>
                      <div className="svc-info">
                        <h4>{s.name}</h4>
                        <span className="svc-meta">
                          {priceText(s)} <span>· {s.catName}</span>
                        </span>
                      </div>
                      <button type="button" className="toggle" aria-pressed={on} aria-label={`${on ? 'Remove' : 'Add'} ${s.name}`} onClick={() => toggle(s)}>
                        {on ? '✓' : '+'}
                      </button>
                    </div>
                  )
                })
              )}
            </div>
          </div>

          <aside className="summary" aria-label="Your booking">
            <h3>{summaryTitle}</h3>
            <ul className="chosen" id="chosen">
              {n ? (
                t.lines.map((p) => (
                  <li key={p.line.id}>
                    <span>{p.line.name}</span>
                    <span className="price">{priceText(p.line)}</span>
                    <button type="button" className="x" aria-label={`Remove ${p.line.name}`} onClick={() => cartActions.remove(p.line.id)}>
                      ×
                    </button>
                  </li>
                ))
              ) : (
                <li style={{ gridTemplateColumns: '1fr' }}>
                  <span className="muted">Nothing yet. Tap + next to a service to add it.</span>
                </li>
              )}
            </ul>
            <div className="totals" id="totals">
              <div>
                <span>Services</span>
                <span>{n}</span>
              </div>
              {t.applied.map((a) => (
                <div key={a.id} className="discount-row">
                  <span>{a.title}</span>
                  <span>−{inr(a.amount)}</span>
                </div>
              ))}
              <div className="grand">
                <span>{t.hasFrom ? 'Total from' : 'Total'}</span>
                <span>{inr(t.afterDiscount)}</span>
              </div>
              {t.hasFrom && (
                <p className="muted" style={{ fontSize: '.82rem' }}>
                  Includes starting prices; we confirm the final price on WhatsApp.
                </p>
              )}
            </div>
            <a
              className={`btn btn-primary${n ? '' : ' disabled'}`}
              id="go"
              href="/cart"
              aria-disabled={n ? 'false' : 'true'}
              onClick={(e) => {
                if (!n) {
                  e.preventDefault()
                  toast('Add at least one service first')
                }
              }}
            >
              Continue to booking
            </a>
            <button className="link-btn" id="clear" type="button" style={{ justifySelf: 'start' }} hidden={!n} onClick={() => cartActions.clear()}>
              Clear all
            </button>
          </aside>
        </div>
      </section>
      <div className="mobile-bar" aria-hidden="true">
        <div className="mb-total">
          <b id="mb-total">{total}</b>
          <span id="mb-meta">
            {n} service{n === 1 ? '' : 's'}
          </span>
        </div>
        <a className="btn btn-sm" href="/cart" tabIndex={-1}>
          Continue
        </a>
      </div>
    </>
  )
}
