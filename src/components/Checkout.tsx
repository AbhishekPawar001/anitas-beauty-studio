'use client'
import React, { useEffect, useState } from 'react'
import { hasFirstVisitOffer, inr, priceCart, priceText, type OfferRule, type Priced } from '@/lib/pricing'
import { cartActions, useCartIds } from './cart-store'
import type { ClientLine } from './ui'

/* Cart page: services in the cart, then where / when / details / payment, then the booking goes to
   the inbox (server re-checks every price) and the customer sends it to the studio on WhatsApp.
   Wording and layout follow the old static cart page. */

type Settings = {
  whatsapp: string
  phoneDisplay: string
  address: string
  homeVisitFee: number
  homeVisitFreeAbove: number
  slots: string[]
  noticeHours: number
  bookingDays: number
  replyPromise: string
}
type Texts = { heading: string; emptyHeading: string; emptyText: string; confirmText: string }
type Summary = {
  lines: { name: string; price: number; final: number; from: boolean; offer: string | null }[]
  subtotal: number
  discount: number
  fee: number
  total: number
  hasFrom: boolean
  applied: { title: string; amount: number }[]
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const fmtTime = (hm: string) => {
  const [h, m] = hm.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`
}

const fromPriced = (p: Priced): Summary => ({
  lines: p.lines.map((l) => ({ name: l.line.name, price: l.line.price, final: l.final, from: l.line.from, offer: l.offer })),
  subtotal: p.subtotal,
  discount: p.discount,
  fee: p.fee,
  total: p.total,
  hasFrom: p.hasFrom,
  applied: p.applied.map((a) => ({ title: a.title, amount: a.amount })),
})

function Chip(props: { name: string; value: string; label: string; small?: string; checked: boolean; disabled?: boolean; onChange: () => void }) {
  const id = `f-${props.name}-${props.value.replace(/[^a-z0-9]/gi, '')}`
  return (
    <label className="choice">
      <input type="radio" id={id} name={props.name} value={props.value} checked={props.checked} disabled={props.disabled} onChange={props.onChange} />
      <span>
        {props.label}
        {props.small && <small>{props.small}</small>}
      </span>
    </label>
  )
}

export function Checkout({ lines, offers, settings: S, texts }: { lines: ClientLine[]; offers: OfferRule[]; settings: Settings; texts: Texts }) {
  const [ready, setReady] = useState(false)
  const [now, setNow] = useState(0)
  useEffect(() => {
    setReady(true)
    setNow(Date.now())
  }, [])
  const ids = useCartIds()
  const byId = new Map(lines.map((l) => [l.id, l]))
  const cart = ids.map((id) => byId.get(id)).filter((l): l is ClientLine => Boolean(l))

  const [where, setWhere] = useState<'studio' | 'home'>('studio')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [pay, setPay] = useState<'online' | 'later'>('online')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [notes, setNotes] = useState('')
  const [firstVisit, setFirstVisit] = useState(false)
  const [website, setWebsite] = useState('') // spam trap
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<null | { ref: string; when: string; where: string; services: string; totalLabel: string; total: string; url: string; online: boolean }>(null)

  const days = Array.from({ length: S.bookingDays }, (_, i) => {
    const d = new Date(now || Date.now())
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + i)
  })
  const day = date || (days[0] ? iso(days[0]) : '')
  const slotOpen = (dayIso: string, hm: string) => {
    const n = new Date()
    if (dayIso !== iso(n)) return true
    const [h, m] = hm.split(':').map(Number)
    return h * 60 + m >= n.getHours() * 60 + n.getMinutes() + S.noticeHours * 60
  }
  const chosenTime = time && slotOpen(day, time) ? time : ''
  const showFirstVisit = hasFirstVisitOffer(offers, now || Date.now())
  const t = priceCart(cart, offers, {
    where,
    firstVisit: showFirstVisit && firstVisit,
    now: now || Date.now(),
    homeVisitFee: S.homeVisitFee,
    homeVisitFreeAbove: S.homeVisitFreeAbove,
  })
  const money = (n: number, hasFrom = t.hasFrom) => (hasFrom ? 'from ' : '') + inr(n)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const digits = phone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '')
    const problem = !chosenTime
      ? 'Choose a start time.'
      : !name.trim()
        ? 'Add your name.'
        : digits.length !== 10
          ? 'Enter a 10-digit mobile number.'
          : where === 'home' && address.trim().length < 10
            ? 'Add your full home address.'
            : ''
    if (problem) return setErr(problem)
    setErr('')
    setBusy(true)

    // Save to the inbox; the server re-prices everything. If it can't be reached, the booking still
    // goes out on WhatsApp with the prices worked out here.
    let ref = 'AB-' + Date.now().toString().slice(-6)
    let sum = fromPriced(t)
    try {
      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), 10000)
      const res = await fetch('/api/bookings/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lines: cart.map((l) => l.id),
          where,
          address: address.trim(),
          date: day,
          time: chosenTime,
          payment: pay,
          name: name.trim(),
          phone: digits,
          notes: notes.trim(),
          firstVisit: showFirstVisit && firstVisit,
          website,
        }),
        signal: ctrl.signal,
      })
      clearTimeout(timer)
      const data = await res.json().catch(() => null)
      if (res.status === 400 && data?.error) {
        setBusy(false)
        return setErr(data.error)
      }
      if (res.ok && data?.ref) {
        ref = data.ref
        if (data.summary) sum = data.summary
      }
    } catch {
      // network problem: keep the local reference and prices
    }

    const d = new Date(day + 'T00:00:00')
    const when = `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}, ${fmtTime(chosenTime)}`
    const m = (n: number) => (sum.hasFrom ? 'from ' : '') + inr(n)
    const itemLines = sum.lines.map((l) => {
      const base = `• ${l.name} – ${(l.from ? 'from ' : '') + inr(l.price)}`
      return l.final < l.price ? `${base} → ${inr(l.final)} (${l.offer})` : base
    })
    const msg =
      `Hi Anita's, new booking ${ref}\n\n` +
      itemLines.join('\n') +
      '\n\n' +
      (sum.discount > 0 ? `Offers: −${inr(sum.discount)} (${sum.applied.map((a) => a.title).join(', ')})\n` : '') +
      (sum.hasFrom ? 'Estimated total: ' : 'Total: ') +
      m(sum.total) +
      (sum.fee ? ` (incl. ${inr(sum.fee)} travel)` : '') +
      `\nWhen: ${when}` +
      `\nWhere: ${where === 'home' ? 'Home – ' + address.trim() : 'Studio'}` +
      `\nPayment: ${pay === 'online' ? 'Pay online – please send link' : 'Pay after service'}` +
      `\nName: ${name.trim()}\nPhone: ${digits}` +
      (showFirstVisit && firstVisit ? '\nFirst visit: yes' : '') +
      (notes.trim() ? `\nNotes: ${notes.trim()}` : '')

    cartActions.clear()
    setBusy(false)
    setDone({
      ref,
      when,
      where: where === 'home' ? 'At your home' : 'At the studio',
      services: sum.lines.map((l) => l.name).join(', '),
      totalLabel: sum.hasFrom ? 'Estimated total' : 'Total',
      total: m(sum.total),
      url: `https://wa.me/${S.whatsapp}?text=${encodeURIComponent(msg)}`,
      online: pay === 'online',
    })
    window.scrollTo(0, 0)
  }

  const hero = (heading: string) => (
    <section className="page-hero">
      <div className="wrap">
        <p className="crumbs">
          <a href="/">Home</a> / Cart
        </p>
        <h1 id="heading">{heading}</h1>
      </div>
    </section>
  )

  let view: React.ReactNode
  if (!ready) view = <div style={{ minHeight: '40vh' }} />
  else if (done) {
    view = (
      <div className="confirm">
        <p className="eyebrow">Booking request</p>
        <p className="order-id">{done.ref}</p>
        <p className="lede">
          {texts.confirmText} {S.replyPromise}
          {done.online ? ' with your secure payment link.' : '.'}
        </p>
        <dl>
          <dt>When</dt>
          <dd>{done.when}</dd>
          <dt>Where</dt>
          <dd>{done.where}</dd>
          <dt>Services</dt>
          <dd>{done.services}</dd>
          <dt>{done.totalLabel}</dt>
          <dd>{done.total}</dd>
        </dl>
        <a className="btn btn-primary" style={{ justifySelf: 'start' }} href={done.url} target="_blank" rel="noopener">
          Send booking on WhatsApp
        </a>
        <p className="muted" style={{ fontSize: '.85rem' }}>
          WhatsApp not opening? Message {S.phoneDisplay} with your booking number {done.ref}.
        </p>
      </div>
    )
  } else if (!cart.length) {
    view = (
      <div className="empty-cart">
        <h2>{texts.emptyHeading}</h2>
        <p className="lede">{texts.emptyText}</p>
        <div className="hero-actions" style={{ justifyContent: 'center' }}>
          <a className="btn btn-primary" href="/services">
            See services
          </a>
          <a className="btn btn-ghost" href="/packages">
            Makeup packages
          </a>
        </div>
      </div>
    )
  } else {
    view = (
      <div className="cart-grid">
        <div className="cart-list">
          {t.lines.map((p) => (
            <article className="cart-item" key={p.line.id}>
              <div className="ci-top">
                <div>
                  <p className="ci-kind">{p.line.catName}</p>
                  <h3>{p.line.name}</h3>
                  {p.discount > 0 && <p className="ci-offer">{p.offer}</p>}
                </div>
                <div className="ci-price">
                  {p.discount > 0 ? (
                    <>
                      <s className="muted">{inr(p.line.price)}</s> <b>{(p.line.from ? 'from ' : '') + inr(p.final)}</b>
                    </>
                  ) : (
                    <b>{priceText(p.line)}</b>
                  )}
                </div>
              </div>
              <div className="ci-actions">
                <button type="button" className="link-btn" onClick={() => cartActions.remove(p.line.id)}>
                  Remove
                </button>
              </div>
            </article>
          ))}
          {t.hasFrom && (
            <p className="muted" style={{ fontSize: '.88rem' }}>
              Prices marked &quot;from&quot; are starting prices. Describe the look you want in the notes and we&apos;ll confirm your final price on WhatsApp.
            </p>
          )}
          <p>
            <a className="link-btn" href="/build">
              Add more services
            </a>
          </p>
        </div>
        <form className="checkout" id="checkout" noValidate onSubmit={submit}>
          <div className="panel">
            <h3>1. Where</h3>
            <fieldset>
              <legend>Visit type</legend>
              <div className="chips">
                <Chip name="where" value="studio" label="At the studio" checked={where === 'studio'} onChange={() => setWhere('studio')} />
                <Chip
                  name="where"
                  value="home"
                  label="At my home"
                  small={t.afterDiscount >= S.homeVisitFreeAbove ? 'Free travel' : `₹${S.homeVisitFee} travel fee`}
                  checked={where === 'home'}
                  onChange={() => setWhere('home')}
                />
              </div>
            </fieldset>
            {where === 'home' ? (
              <div className="field">
                <label htmlFor="f-address">Home address</label>
                <textarea id="f-address" placeholder="Flat, building, street, landmark, pin code" value={address} onChange={(e) => setAddress(e.target.value)} />
              </div>
            ) : (
              <p className="muted" style={{ fontSize: '.88rem' }}>
                Studio: {S.address}
              </p>
            )}
          </div>

          <div className="panel">
            <h3>2. When</h3>
            <fieldset>
              <legend>Date</legend>
              <div className="chips">
                {days.map((d, i) => (
                  <Chip
                    key={iso(d)}
                    name="date"
                    value={iso(d)}
                    label={i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : DAYS[d.getDay()]}
                    small={`${d.getDate()} ${MONTHS[d.getMonth()]}`}
                    checked={day === iso(d)}
                    onChange={() => setDate(iso(d))}
                  />
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend>Start time</legend>
              <div className="chips">
                {S.slots.map((s) => (
                  <Chip key={s} name="time" value={s} label={fmtTime(s)} checked={chosenTime === s} disabled={!slotOpen(day, s)} onChange={() => setTime(s)} />
                ))}
              </div>
            </fieldset>
            <p className="muted" style={{ fontSize: '.85rem' }}>
              Same-day slots need {S.noticeHours} hours&apos; notice.
            </p>
          </div>

          <div className="panel">
            <h3>3. Your details</h3>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="f-name">Name</label>
                <input id="f-name" autoComplete="name" placeholder="Priya Sharma" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="f-phone">Mobile number</label>
                <input id="f-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="98765 43210" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
              <div className="field full">
                <label htmlFor="f-notes">Notes (optional)</label>
                <textarea
                  id="f-notes"
                  placeholder="Skin concerns, allergies, the makeup look you want, gift recipient"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
              {showFirstVisit && (
                <label className="field full first-visit">
                  <input type="checkbox" checked={firstVisit} onChange={(e) => setFirstVisit(e.target.checked)} /> This is my first visit to Anita&apos;s
                </label>
              )}
              <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, overflow: 'hidden' }}>
                <label htmlFor="f-website">Website</label>
                <input id="f-website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
              </div>
            </div>
          </div>

          <div className="panel">
            <h3>4. Payment</h3>
            <fieldset>
              <legend className="sr" hidden>
                Payment method
              </legend>
              <div className="pay-opts">
                <Chip
                  name="pay"
                  value="online"
                  label="Pay online now (UPI / card)"
                  small="We send a secure payment link on WhatsApp with your confirmation"
                  checked={pay === 'online'}
                  onChange={() => setPay('online')}
                />
                <Chip name="pay" value="later" label="Pay after the service" small="UPI, card or cash to your beautician" checked={pay === 'later'} onChange={() => setPay('later')} />
              </div>
            </fieldset>
            <div className="totals">
              <div>
                <span>Services ({t.lines.length})</span>
                <span>{money(t.subtotal)}</span>
              </div>
              {t.applied.map((a) => (
                <div key={a.id} className="discount-row">
                  <span>{a.title}</span>
                  <span>−{inr(a.amount)}</span>
                </div>
              ))}
              {where === 'home' && (
                <div>
                  <span>Home visit travel</span>
                  <span>{t.fee ? inr(t.fee) : 'Free'}</span>
                </div>
              )}
              <div className="grand">
                <span>{t.hasFrom ? 'Estimated total' : 'To pay'}</span>
                <span>{money(t.total)}</span>
              </div>
            </div>
            <p className="form-error" id="err" hidden={!err}>
              {err}
            </p>
            <button className="btn btn-primary" type="submit" disabled={busy}>
              {busy ? 'Placing booking…' : `Place booking · ${money(t.total)}`}
            </button>
          </div>
        </form>
      </div>
    )
  }

  return (
    <>
      {hero(done ? 'Almost done' : texts.heading)}
      <section className="section" style={{ paddingTop: '2rem' }}>
        <div className="wrap" id="view">
          {view}
        </div>
      </section>
    </>
  )
}
