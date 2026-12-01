import React from 'react'
import type { SiteData } from '@/lib/content'
import { tokenValues } from '@/lib/content'
import { fmt, paragraphs, safeHref, type Tokens } from '@/lib/format'
import { resolvePick, toImg, type Line } from '@/lib/menu'
import { inr, isLive, lineBadge, priceText } from '@/lib/pricing'
import { Builder } from './Builder'
import { Checkout } from './Checkout'
import { AddButton } from './client'
import { ContactBlock } from './ContactBlock'
import { QuickPicks } from './QuickPicks'
import { Icon, Pic, toClientLine } from './ui'

/* Draws the sections of a page. Markup and class names are the same as the old static site, so
   its stylesheet (site.css) applies unchanged. */

type Block = Record<string, any> & { blockType: string; id?: string }
type Ctx = { site: SiteData; t: Tokens; now: number }

const href = (link: string | null | undefined) => (link ? (safeHref(link) ?? '#') : '#')
const picks = (ctx: Ctx, arr: any[] | undefined): Line[] =>
  (arr ?? []).map((p) => resolvePick(ctx.site.menu, p)).filter((l): l is Line => Boolean(l))

/* Spacing like the old pages: a plain section right after another plain section has no top padding;
   the first section after a page heading starts closer. */
// (The gallery is left out on purpose: on the old home page the FAQ after it kept its full spacing.)
const PLAIN = new Set(['categoryGrid', 'quickPicks', 'features', 'visitCards', 'steps', 'faq', 'priceList', 'contact', 'textSection', 'builder'])
function spacing(block: Block, prev: Block | undefined): React.CSSProperties | undefined {
  if (!prev) return undefined
  if (prev.blockType === 'pageHero') return { paddingTop: ['priceList', 'contact'].includes(block.blockType) ? '2.5rem' : '2rem' }
  const ownBackground = (block.blockType === 'packageCards' && block.tinted) || (block.blockType === 'splitBand' && block.dark !== false)
  if (ownBackground) return undefined
  const prevPlain = PLAIN.has(prev.blockType) || (prev.blockType === 'packageCards' && !prev.tinted) || (prev.blockType === 'splitBand' && !prev.dark)
  return prevPlain ? { paddingTop: 0 } : undefined
}

function Head({ b, ctx, style }: { b: Block; ctx: Ctx; style?: React.CSSProperties }) {
  return (
    <div className="section-head" style={style}>
      {b.eyebrow && <p className="eyebrow">{b.eyebrow}</p>}
      {b.heading && <h2>{b.heading}</h2>}
      {b.lede && <p className="lede">{fmt(b.lede, ctx.t)}</p>}
    </div>
  )
}

function HeadRow({ b, ctx, button }: { b: Block; ctx: Ctx; button?: { label?: string; link?: string } }) {
  if (!button?.label) return <Head b={b} ctx={ctx} />
  return (
    <div className="sec-head-row">
      <Head b={b} ctx={ctx} />
      <a className="btn btn-ghost" href={href(button.link)}>
        {button.label}
      </a>
    </div>
  )
}

function PageHero({ b, ctx, next }: { b: Block; ctx: Ctx; next?: Block }) {
  return (
    <section className="page-hero">
      <div className="wrap">
        {b.crumb && (
          <p className="crumbs">
            <a href="/">Home</a> / {b.crumb}
          </p>
        )}
        <h1>{b.heading}</h1>
        {b.lede && <p className="lede">{fmt(b.lede, ctx.t)}</p>}
        {next?.blockType === 'priceList' && (
          <div className="tabs" id="jump" aria-label="Jump to category">
            {ctx.site.menu.categories.map((c) => (
              <a key={c.id} className="tab" style={{ textDecoration: 'none' }} href={`#${c.anchor}`}>
                {c.name}
              </a>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}

function Hero({ b, ctx }: { b: Block; ctx: Ctx }) {
  const card = picks(ctx, b.priceCard?.items)
  return (
    <section className="hero">
      <div className="wrap hero-grid">
        <div className="hero-copy">
          {b.eyebrow && <p className="eyebrow">{b.eyebrow}</p>}
          <h1>{fmt(b.heading, ctx.t)}</h1>
          {b.lede && <p className="lede">{fmt(b.lede, ctx.t)}</p>}
          {b.chips?.length > 0 && (
            <div className="trust-chips" aria-label="Why clients trust us">
              {b.chips.map((c: any) => (
                <span key={c.id}>
                  <Icon name={c.icon} size={16} stroke={2} />
                  {c.text}
                </span>
              ))}
            </div>
          )}
          {b.buttons?.length > 0 && (
            <div className="hero-actions">
              {b.buttons.map((x: any) => (
                <a key={x.id} className={`btn btn-${x.style === 'ghost' ? 'ghost' : 'primary'}`} href={href(x.link)}>
                  {x.label}
                </a>
              ))}
            </div>
          )}
          {b.facts?.length > 0 && (
            <div className="hero-facts">
              {b.facts.map((f: any) => (
                <div key={f.id}>
                  <strong>{fmt(f.value, ctx.t)}</strong>
                  {f.label}
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="arch arch-photo">
          <Pic img={toImg(b.image)} width={1200} height={1500} eager prefer="large" sizes="(max-width: 860px) 26rem, 36rem" />
          {b.priceCard?.title && card.length > 0 && (
            <div className="slot-card">
              <div className="title">
                <span className="dot"></span>
                {b.priceCard.title}
              </div>
              {card.map((l) => (
                <div className="row" key={l.id}>
                  <span>{l.name}</span>
                  <span>{inr(l.price)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function OfferBand({ b, ctx }: { b: Block; ctx: Ctx }) {
  const items =
    b.source === 'offers'
      ? ctx.site.offers
          .filter((o) => o.banner && isLive(o, ctx.now))
          .map((o) => ({
            key: o.id,
            title: o.title,
            text: o.banner!.text,
            small: o.banner!.smallPrint,
            button: o.banner!.buttonLabel ? { label: o.banner!.buttonLabel, link: o.banner!.buttonLink } : b.button,
          }))
      : [{ key: b.id ?? 'offer', title: b.title, text: b.text, small: b.smallPrint, button: b.button }]
  return (
    <>
      {items.map((o) => (
        <section className="offer" aria-label="Current offer" key={o.key}>
          <div className="wrap">
            <p>
              {o.title && <b>{o.title}</b>} {fmt(o.text, ctx.t)}
              {o.small && <small>{fmt(o.small, ctx.t)}</small>}
            </p>
            {o.button?.label && (
              <a className="btn btn-sm" href={href(o.button.link)}>
                {o.button.label}
              </a>
            )}
          </div>
        </section>
      ))}
    </>
  )
}

function Promise_({ b, ctx }: { b: Block; ctx: Ctx }) {
  return (
    <section className="promise" aria-label="Our promise">
      <div className="wrap">
        <ul>
          {(b.items ?? []).map((i: any) => (
            <li key={i.id}>
              <b>{i.title}</b>
              {fmt(i.text, ctx.t)}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function CategoryGrid({ b, ctx, style }: { b: Block; ctx: Ctx; style?: React.CSSProperties }) {
  return (
    <section className="section" style={style}>
      <div className="wrap">
        <HeadRow b={b} ctx={ctx} button={b.button} />
        <div className="cat-grid" id="cat-grid">
          {ctx.site.menu.categories.map((c) => (
            <a key={c.id} className="cat-card" href={`/services#${c.anchor}`}>
              <Pic img={c.image} alt="" width={800} height={800} sizes="(max-width: 520px) 100vw, (max-width: 900px) 50vw, 25vw" />
              <div>
                <h3>{c.name}</h3>
                <p>{c.blurb}</p>
                <span className="from">
                  {c.lines.length} services · from {inr(Math.min(...c.lines.map((l) => l.price)))}
                </span>
              </div>
            </a>
          ))}
        </div>
      </div>
    </section>
  )
}

function PackageCards({ b, ctx, style }: { b: Block; ctx: Ctx; style?: React.CSSProperties }) {
  const cards = picks(ctx, b.items)
  const c = b.customCard ?? {}
  return (
    <section className="section" style={{ ...style, ...(b.tinted ? { background: 'var(--surface-2)' } : {}) }}>
      <div className="wrap">
        {b.heading && <HeadRow b={b} ctx={ctx} button={b.button} />}
        <div className="pkg-grid" id={b.heading ? 'featured' : 'grid'}>
          {cards.map((s) => {
            const badge = lineBadge(s, ctx.site.offers, ctx.now)
            return (
              <article className="pkg has-img" id={s.id} key={s.id}>
                <div className="pkg-img tall">
                  <Pic img={s.image} alt="" width={340} height={280} sizes="(max-width: 640px) 100vw, (max-width: 960px) 50vw, 33vw" />
                </div>
                <h3>{s.name}</h3>
                <div className="pkg-price">
                  {s.from && <span className="muted">Starting</span>}
                  <b>{inr(s.price)}</b>
                  {badge && <span className="offer-badge">{badge}</span>}
                </div>
                <div className="pkg-actions">
                  <AddButton id={s.id} name={s.name} variant="pkg" />
                </div>
              </article>
            )
          })}
          {c.show && (
            <article className="pkg pkg-custom">
              {c.label && <p className="pkg-group">{c.label}</p>}
              {c.title && <h3>{c.title}</h3>}
              {c.text && <p className="muted">{fmt(c.text, ctx.t)}</p>}
              {c.buttonLabel && (
                <a className="btn btn-primary btn-sm" href={href(c.buttonLink)}>
                  {c.buttonLabel}
                </a>
              )}
            </article>
          )}
        </div>
      </div>
    </section>
  )
}

function Features({ b, ctx, style }: { b: Block; ctx: Ctx; style?: React.CSSProperties }) {
  return (
    <section className="section" style={style}>
      <div className="wrap">
        <Head b={b} ctx={ctx} />
        <div className="why-grid">
          {(b.items ?? []).map((i: any) => (
            <div className="why" key={i.id}>
              <span className="ico">
                <Icon name={i.icon} />
              </span>
              <h3>{i.title}</h3>
              <p>{fmt(i.text, ctx.t)}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function SplitBand({ b, ctx, style }: { b: Block; ctx: Ctx; style?: React.CSSProperties }) {
  const dark = b.dark !== false
  return (
    <section className={`section${dark ? ' band' : ''}`} style={dark ? undefined : style}>
      <div className="wrap split">
        <div className="split-img">
          <Pic img={toImg(b.image)} width={1000} height={1100} sizes="(max-width: 860px) 100vw, 50vw" prefer="large" />
        </div>
        <div className="split-copy">
          {b.eyebrow && <p className="eyebrow">{b.eyebrow}</p>}
          <h2>{b.heading}</h2>
          {b.lede && <p className="lede">{fmt(b.lede, ctx.t)}</p>}
          {b.points?.length > 0 && (
            <ul className="ticks">
              {b.points.map((p: any) => (
                <li key={p.id}>{fmt(p.text, ctx.t)}</li>
              ))}
            </ul>
          )}
          {b.buttons?.length > 0 && (
            <div className="hero-actions">
              {b.buttons.map((x: any) => {
                const ghost = x.style === 'ghost'
                const bandStyle: React.CSSProperties | undefined = dark
                  ? ghost
                    ? { color: 'var(--band-ink)', borderColor: 'color-mix(in srgb, var(--band-ink) 35%, transparent)' }
                    : { background: 'var(--band-ink)', color: 'var(--band)' }
                  : undefined
                return (
                  <a key={x.id} className={`btn btn-${ghost ? 'ghost' : 'primary'}`} style={bandStyle} href={href(x.link)}>
                    {x.label}
                  </a>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function VisitCards({ b, ctx, style }: { b: Block; ctx: Ctx; style?: React.CSSProperties }) {
  return (
    <section className="section" style={style}>
      <div className="wrap">
        <Head b={b} ctx={ctx} />
        <div className="visit-grid">
          {(b.cards ?? []).map((c: any) => (
            <div className="visit" key={c.id}>
              <div className="visit-img">
                <Pic img={toImg(c.image)} width={1000} height={700} sizes="(max-width: 760px) 100vw, 50vw" />
              </div>
              <h3>{c.title}</h3>
              {c.text && <p className="lede">{fmt(c.text, ctx.t)}</p>}
              {c.points?.length > 0 && (
                <ul>
                  {c.points.map((p: any) => (
                    <li key={p.id}>{fmt(p.text, ctx.t)}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function Steps({ b, ctx, style }: { b: Block; ctx: Ctx; style?: React.CSSProperties }) {
  return (
    <section className="section" style={style}>
      <div className="wrap">
        <Head b={b} ctx={ctx} />
        <ol className="steps">
          {(b.steps ?? []).map((s: any) => (
            <li key={s.id}>
              <b>{s.title}</b>
              {s.text && <p>{fmt(s.text, ctx.t)}</p>}
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

function Gallery({ b, ctx, style }: { b: Block; ctx: Ctx; style?: React.CSSProperties }) {
  return (
    <section className="section" style={style}>
      <div className="wrap">
        <HeadRow b={b} ctx={ctx} button={b.button} />
        <div className="gallery">
          {(b.images ?? []).map((g: any) => (
            <figure key={g.id} className={g.shape === 'normal' ? undefined : g.shape}>
              <Pic img={toImg(g.image)} sizes={g.shape === 'wide' ? '(max-width: 760px) 100vw, 50vw' : '(max-width: 760px) 50vw, 25vw'} />
            </figure>
          ))}
        </div>
      </div>
    </section>
  )
}

function Faq({ b, ctx, style }: { b: Block; ctx: Ctx; style?: React.CSSProperties }) {
  return (
    <section className="section" style={style}>
      <div className="wrap faq-grid">
        <Head b={b} ctx={ctx} style={{ marginBottom: 0 }} />
        <div className="faq-list">
          {(b.items ?? []).map((q: any, i: number) => (
            <details key={q.id} open={i === 0 && b.openFirst !== false}>
              <summary>{q.question}</summary>
              <p>{fmt(q.answer, ctx.t)}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}

function CtaCards({ b, ctx }: { b: Block; ctx: Ctx }) {
  return (
    <section className="section cta-band">
      <div className="wrap cta-grid">
        {(b.cards ?? []).map((c: any) => (
          <div key={c.id} className={`cta-card${c.dark ? ' dark' : ''}`}>
            {c.eyebrow && <p className="eyebrow">{c.eyebrow}</p>}
            <h2>{c.heading}</h2>
            {c.text && <p className={c.dark ? undefined : 'muted'}>{fmt(c.text, ctx.t)}</p>}
            {c.buttonLabel && (
              <a className={c.dark ? 'btn' : 'btn btn-ghost'} href={href(c.buttonLink)}>
                {c.buttonLabel}
              </a>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}

function PriceList({ b, ctx, style }: { b: Block; ctx: Ctx; style?: React.CSSProperties }) {
  const badge = (l: Line) => {
    const x = lineBadge(l, ctx.site.offers, ctx.now)
    return x ? <span className="offer-badge">{x}</span> : null
  }
  return (
    <section className="section" style={style}>
      <div className="wrap" id="menu">
        {ctx.site.menu.categories.map((c) => (
          <div className="cat-block" id={c.anchor} key={c.id}>
            <div className="cat-banner">
              <Pic img={c.image} alt="" width={800} height={800} prefer="thumb" sizes="160px" />
              <div>
                <h2>{c.name}</h2>
                <p className="lede">{c.blurb}</p>
              </div>
            </div>
            {c.columns.length ? (
              <div className="price-table" role="table" aria-label={`${c.name} prices`}>
                <div className="pt-row pt-head" role="row">
                  <span role="columnheader">Service</span>
                  {c.columns.map((col) => (
                    <span role="columnheader" key={col}>
                      {col}
                    </span>
                  ))}
                </div>
                {c.rows.map((r) => (
                  <div className="pt-row" role="row" key={String(r.svc)}>
                    <h4 role="rowheader">{r.item}</h4>
                    {c.columns.map((col, i) => {
                      const l = r.lines[i]
                      return (
                        <div className="pt-cell" role="cell" key={col}>
                          {l ? (
                            <>
                              <span className="price">{priceText(l)}</span>
                              {badge(l)}
                              <AddButton id={l.id} name={l.name} variant="row" />
                            </>
                          ) : (
                            <span className="na" aria-label="Not offered">
                              —
                            </span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                ))}
              </div>
            ) : (
              <div className="menu-card">
                {c.lines.map((l) => (
                  <div className="item item-row" key={l.id}>
                    <div className="item-top">
                      <h4>{l.name}</h4>
                      <span className="leader"></span>
                      <span className="price">{priceText(l)}</span>
                      {badge(l)}
                      <AddButton id={l.id} name={l.name} variant="row" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      {b.note && (
        <div className="wrap">
          <p className="muted" style={{ marginTop: '2rem', fontSize: '.88rem' }}>
            {fmt(b.note, ctx.t)}
          </p>
        </div>
      )}
    </section>
  )
}

function TextSection({ b, ctx, style }: { b: Block; ctx: Ctx; style?: React.CSSProperties }) {
  return (
    <section className="section" style={style}>
      <div className="wrap text-section">
        {(b.eyebrow || b.heading) && <Head b={{ ...b, lede: null }} ctx={ctx} />}
        <div className="prose">{paragraphs(b.body, ctx.t)}</div>
        {b.button?.label && (
          <a className="btn btn-ghost" href={href(b.button.link)}>
            {b.button.label}
          </a>
        )}
      </div>
    </section>
  )
}

export function RenderBlocks({ blocks, site }: { blocks: Block[]; site: SiteData }) {
  const ctx: Ctx = { site, t: tokenValues(site), now: Date.now() }
  const S = site.settings
  return (
    <>
      {(blocks ?? []).map((b, i) => {
        const prev = blocks[i - 1]
        const style = spacing(b, prev)
        const key = b.id ?? `${b.blockType}-${i}`
        switch (b.blockType) {
          case 'pageHero':
            return <PageHero key={key} b={b} ctx={ctx} next={blocks[i + 1]} />
          case 'hero':
            return <Hero key={key} b={b} ctx={ctx} />
          case 'offerBand':
            return <OfferBand key={key} b={b} ctx={ctx} />
          case 'promise':
            return <Promise_ key={key} b={b} ctx={ctx} />
          case 'categoryGrid':
            return <CategoryGrid key={key} b={b} ctx={ctx} style={style} />
          case 'quickPicks': {
            const items = picks(ctx, b.items)
            const badges: Record<string, string> = {}
            for (const l of items) {
              const x = lineBadge(l, site.offers, ctx.now)
              if (x) badges[l.id] = x
            }
            return (
              <QuickPicks
                key={key}
                eyebrow={b.eyebrow}
                heading={b.heading}
                showTabs={b.showTabs !== false}
                items={items.map(toClientLine)}
                badges={badges}
                categoryOrder={site.menu.categories.map((c) => c.name)}
                style={style}
              />
            )
          }
          case 'packageCards':
            return <PackageCards key={key} b={b} ctx={ctx} style={style} />
          case 'features':
            return <Features key={key} b={b} ctx={ctx} style={style} />
          case 'splitBand':
            return <SplitBand key={key} b={b} ctx={ctx} style={style} />
          case 'visitCards':
            return <VisitCards key={key} b={b} ctx={ctx} style={style} />
          case 'steps':
            return <Steps key={key} b={b} ctx={ctx} style={style} />
          case 'gallery':
            return <Gallery key={key} b={b} ctx={ctx} style={style} />
          case 'faq':
            return <Faq key={key} b={b} ctx={ctx} style={style} />
          case 'ctaCards':
            return <CtaCards key={key} b={b} ctx={ctx} />
          case 'priceList':
            return <PriceList key={key} b={b} ctx={ctx} style={style} />
          case 'builder':
            return (
              <Builder
                key={key}
                lines={site.menu.lines.map(toClientLine)}
                categories={site.menu.categories.map((c) => c.name)}
                offers={site.offers}
                fee={S.homeVisitFee}
                freeAbove={S.homeVisitFreeAbove}
                summaryTitle={b.summaryTitle || 'Your booking'}
                searchPlaceholder={b.searchPlaceholder || 'Search services'}
                style={style}
              />
            )
          case 'checkout':
            return (
              <Checkout
                key={key}
                lines={site.menu.lines.map(toClientLine)}
                offers={site.offers}
                settings={{
                  whatsapp: S.whatsapp,
                  phoneDisplay: S.phoneDisplay,
                  address: S.address,
                  homeVisitFee: S.homeVisitFee,
                  homeVisitFreeAbove: S.homeVisitFreeAbove,
                  slots: S.slots,
                  noticeHours: S.noticeHours,
                  bookingDays: S.bookingDays,
                  replyPromise: S.replyPromise,
                }}
                texts={{
                  heading: b.heading || 'Your cart',
                  emptyHeading: b.emptyHeading || 'Your cart is empty',
                  emptyText: b.emptyText || '',
                  confirmText: b.confirmText || '',
                }}
              />
            )
          case 'contact':
            return (
              <ContactBlock
                key={key}
                detailsTitle={b.detailsTitle || 'The studio'}
                formTitle={b.formTitle || 'Send us a message'}
                formHint={b.formHint || ''}
                address={S.address}
                phoneDisplay={S.phoneDisplay}
                hours={S.hours}
                homeVisits={[S.homeVisitHours, S.homeVisitArea].filter(Boolean).join(', ')}
                mapsLink={S.mapsLink}
                whatsapp={S.whatsapp}
                style={style}
              />
            )
          case 'textSection':
            return <TextSection key={key} b={b} ctx={ctx} style={style} />
          default:
            return null
        }
      })}
    </>
  )
}
