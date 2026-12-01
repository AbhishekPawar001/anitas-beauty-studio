'use client'
import React, { useEffect, useRef, useState } from 'react'
import { cartActions, toast, useCartIds } from './cart-store'

/** "Add" buttons. Look and wording match the old site:
    row  = price list row ("Add" / "In cart"), card = quick-pick card, pkg = package card. */
export function AddButton({ id, name, variant }: { id: string; name: string; variant: 'row' | 'card' | 'pkg' }) {
  const inCart = useCartIds().includes(id)
  const add = () => {
    if (cartActions.has(id)) return toast(`${name} is already in your cart`, true)
    cartActions.add(id)
    toast(`${name} added to cart`, true)
  }
  if (variant === 'row')
    return (
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        disabled={inCart}
        aria-label={inCart ? `${name} is in your cart` : `Add ${name} to cart`}
        onClick={add}
      >
        {inCart ? 'In cart' : 'Add'}
      </button>
    )
  return (
    <button
      type="button"
      className={`btn ${variant === 'card' && inCart ? 'btn-ghost' : 'btn-primary'} btn-sm`}
      disabled={inCart}
      onClick={add}
    >
      {inCart ? 'In cart' : 'Add to cart'}
    </button>
  )
}

/** The small message at the bottom of the screen ("Fruit Facial added to cart · View cart"). */
export function Toast() {
  const [msg, setMsg] = useState<{ text: string; withLink: boolean } | null>(null)
  const [show, setShow] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    const on = (e: Event) => {
      setMsg((e as CustomEvent).detail)
      setShow(true)
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setShow(false), 3200)
    }
    window.addEventListener('anita:toast', on)
    return () => window.removeEventListener('anita:toast', on)
  }, [])
  // Like the old site, the element only exists once there has been a message (an empty one peeks
  // out at the bottom of the screen).
  if (!msg) return null
  return (
    <div id="toast" className={`toast${show ? ' show' : ''}`} role="status">
      {msg?.text}
      {msg?.withLink && (
        <>
          {' '}
          <a href="/cart">View cart</a>
        </>
      )}
    </div>
  )
}

/** Adds a class to <body> while mounted (the build page needs "has-bar" for its bottom bar). */
export function BodyClass({ name }: { name: string }) {
  useEffect(() => {
    document.body.classList.add(name)
    return () => document.body.classList.remove(name)
  }, [name])
  return null
}

export function SiteHeader({
  nav,
  book,
  studioName,
  lineIds,
  path,
  logo,
  logoDark,
}: {
  nav: { label: string; link: string }[]
  book: { label: string; link: string } | null
  studioName: string
  lineIds: string[]
  /** Logo addresses from Website → Logo & icons (light and dark backgrounds). */
  logo: string
  logoDark: string
  /** Current page address, e.g. "/" or "/services", so the menu marks it already in the server HTML. */
  path: string
}) {
  const [open, setOpen] = useState(false)
  const valid = new Set(lineIds)
  const count = useCartIds().filter((id) => valid.has(id)).length
  const current = (link: string) => ((link.replace(/\/+$/, '') || '/') === path ? 'page' : undefined)
  return (
    <header id="site-header" className="site-header">
      <div className="wrap nav">
        <a className="logo" href="/" aria-label={`${studioName} home`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="logo-light" src={logo} alt="" width={133} height={40} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="logo-dark" src={logoDark} alt="" width={133} height={40} />
        </a>
        <nav aria-label="Main">
          <ul id="nav-list" className={open ? 'open' : undefined}>
            {nav.map((n) => (
              <li key={n.link + n.label}>
                <a href={n.link} aria-current={current(n.link)}>
                  {n.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="nav-actions">
          <a className="cart-btn" href="/cart" aria-label="Cart" aria-current={current('/cart')}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 7h14l-1.2 11.1a2 2 0 0 1-2 1.9H8.2a2 2 0 0 1-2-1.9L5 7Z" />
              <path d="M9 10V6a3 3 0 0 1 6 0v4" />
            </svg>
            <span className="badge" hidden={count === 0}>
              {count}
            </span>
          </a>
          {book && (
            <a className="btn btn-primary btn-sm hide-sm" href={book.link}>
              {book.label}
            </a>
          )}
          <button
            className="menu-btn"
            id="menu-btn"
            type="button"
            aria-expanded={open}
            aria-controls="nav-list"
            aria-label="Menu"
            onClick={() => setOpen((o) => !o)}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
        </div>
      </div>
    </header>
  )
}
