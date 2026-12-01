'use client'
import React, { useRef, useState } from 'react'
import { priceText } from '@/lib/pricing'
import { cartActions, toast, useCartIds } from './cart-store'
import type { ClientLine } from './ui'

/** Home page "Quick picks": category filter buttons and a sideways-scrolling row of service cards. */
export function QuickPicks({
  eyebrow,
  heading,
  showTabs,
  items,
  badges,
  categoryOrder,
  style,
}: {
  eyebrow?: string | null
  heading: string
  showTabs: boolean
  items: ClientLine[]
  badges: Record<string, string>
  /** Category names in menu order; the filter buttons follow it. */
  categoryOrder: string[]
  style?: React.CSSProperties
}) {
  const [cat, setCat] = useState('All')
  const list = useRef<HTMLDivElement>(null)
  const inCart = useCartIds()
  const cats = ['All', ...categoryOrder.filter((c) => items.some((s) => s.catName === c))]
  const shown = items.filter((s) => cat === 'All' || s.catName === cat)
  const scroll = (dir: number) => list.current?.scrollBy({ left: dir * list.current.clientWidth * 0.8, behavior: 'smooth' })
  return (
    <section className="section" style={style}>
      <div className="wrap">
        <div className="sec-head-row">
          <div className="section-head">
            {eyebrow && <p className="eyebrow">{eyebrow}</p>}
            <h2>{heading}</h2>
          </div>
          <div className="scroll-btns">
            <button type="button" aria-label="Scroll left" onClick={() => scroll(-1)}>
              ←
            </button>
            <button type="button" aria-label="Scroll right" onClick={() => scroll(1)}>
              →
            </button>
          </div>
        </div>
        {showTabs && (
          <div className="tabs" role="group" aria-label="Filter popular treatments" style={{ marginBottom: '1.25rem' }}>
            {cats.map((c) => (
              <button
                key={c}
                type="button"
                className="tab"
                aria-pressed={c === cat}
                onClick={() => {
                  setCat(c)
                  if (list.current) list.current.scrollLeft = 0
                }}
              >
                {c}
              </button>
            ))}
          </div>
        )}
        <div className="scroller" ref={list}>
          {shown.map((s) => {
            const added = inCart.includes(s.id)
            return (
              <article className="svc-card" key={s.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {s.img && <img src={s.img} alt="" loading="lazy" width={800} height={600} />}
                <div className="body">
                  <span className="meta">{s.catName}</span>
                  <h4>{s.name}</h4>
                  <div className="meta-row">
                    <span>{badges[s.id] && <span className="offer-badge">{badges[s.id]}</span>}</span>
                    <b>{priceText(s)}</b>
                  </div>
                  <button
                    type="button"
                    className={`btn ${added ? 'btn-ghost' : 'btn-primary'} btn-sm`}
                    disabled={added}
                    onClick={() => {
                      cartActions.add(s.id)
                      toast(`${s.name} added to cart`, true)
                    }}
                  >
                    {added ? 'In cart' : 'Add to cart'}
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
