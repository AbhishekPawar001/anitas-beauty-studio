import Link from 'next/link'
import type { Payload } from 'payload'
import React from 'react'

/* The panel at the top of the admin dashboard: what needs attention, and shortcuts to the screens the
   studio uses most. Server component; reads the database on every visit to the dashboard. */

const TZ = 'Asia/Kolkata'
const when = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

function greeting(now = new Date()) {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: 'numeric', hourCycle: 'h23' }).format(now))
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export async function Welcome({ payload, user }: { payload: Payload; user?: { name?: string | null } | null }) {
  const [newBookings, drafts, scheduled, home] = await Promise.all([
    payload.count({ collection: 'bookings', where: { status: { equals: 'new' } } }),
    payload.find({ collection: 'pages', draft: true, where: { _status: { equals: 'draft' } }, depth: 0, limit: 20, pagination: false }),
    payload.find({
      collection: 'payload-jobs',
      where: { and: [{ taskSlug: { equals: 'schedulePublish' } }, { completedAt: { exists: false } }, { hasError: { not_equals: true } }] },
      sort: 'waitUntil',
      depth: 0,
      limit: 10,
      pagination: false,
    }),
    payload.find({ collection: 'pages', where: { slug: { equals: 'home' } }, depth: 0, limit: 1 }),
  ])

  // Titles for the scheduled changes (pages, or the whole-site screens).
  const pageIds = scheduled.docs
    .map((j: any) => (j.input?.doc?.relationTo === 'pages' ? Number(j.input.doc.value) : NaN))
    .filter((id) => Number.isInteger(id))
  const titles = new Map<string, string>()
  if (pageIds.length) {
    const { docs } = await payload.find({ collection: 'pages', where: { id: { in: pageIds } }, draft: true, depth: 0, limit: 50, pagination: false })
    for (const p of docs as any[]) titles.set(String(p.id), p.title)
  }
  const upcoming = scheduled.docs.map((j: any) => {
    const doc = j.input?.doc
    const isPage = doc?.relationTo === 'pages'
    return {
      id: j.id,
      label: isPage ? (titles.get(String(doc.value)) ?? 'A page') : (j.input?.global ?? 'Content'),
      href: isPage ? `/admin/collections/pages/${doc.value}` : j.input?.global ? `/admin/globals/${j.input.global}` : null,
      action: j.input?.type === 'unpublish' ? 'Unpublish' : 'Publish',
      at: j.waitUntil as string,
    }
  })

  const homeId = (home.docs[0] as any)?.id
  const site = process.env.SITE_URL || 'https://anitasbeautystudio.in'
  const name = String(user?.name || '').split(' ')[0]

  const shortcuts: { href: string; label: string; hint: string; external?: boolean }[] = [
    { href: homeId ? `/admin/collections/pages/${homeId}` : '/admin/collections/pages', label: 'Home page', hint: 'Headings, text, photos and sections' },
    { href: '/admin/collections/services', label: 'Prices', hint: 'Services and what they cost' },
    { href: '/admin/collections/offers', label: 'Offers', hint: 'Discounts, combos and bundles' },
    { href: '/admin/collections/bookings', label: 'Bookings & messages', hint: 'Requests sent from the website' },
    { href: '/admin/globals/settings', label: 'Studio details', hint: 'Phone, address, hours, footer' },
    { href: '/admin/collections/media', label: 'Photos', hint: 'Upload or replace pictures' },
    { href: '/admin/globals/branding', label: 'Logo & icons', hint: 'Header logo and browser-tab icon' },
    { href: site, label: 'Open the website', hint: site.replace(/^https?:\/\//, ''), external: true },
  ]

  return (
    <section className="abs-welcome" aria-label="Overview">
      <h2 className="abs-welcome__title">
        {greeting()}
        {name ? `, ${name}` : ''}
      </h2>

      <div className="abs-welcome__status">
        <Link className={`abs-chip${newBookings.totalDocs ? ' abs-chip--alert' : ''}`} href="/admin/collections/bookings?where[status][equals]=new">
          <strong>{newBookings.totalDocs}</strong> new {newBookings.totalDocs === 1 ? 'booking or message' : 'bookings & messages'}
        </Link>
        {drafts.docs.length > 0 && (
          <Link className="abs-chip abs-chip--draft" href="/admin/collections/pages">
            {plural(drafts.docs.length, 'page has', 'pages have')} changes not published yet:{' '}
            {(drafts.docs as any[]).map((p) => p.title).join(', ')}
          </Link>
        )}
        {upcoming.length === 0 && <span className="abs-chip abs-chip--quiet">Nothing scheduled</span>}
      </div>

      {upcoming.length > 0 && (
        <div className="abs-welcome__scheduled">
          <h3>Scheduled</h3>
          <ul>
            {upcoming.map((u) => (
              <li key={u.id}>
                <span className="abs-welcome__when">{when(u.at)}</span> {u.action}{' '}
                {u.href ? <Link href={u.href}>{u.label}</Link> : u.label}
              </li>
            ))}
          </ul>
        </div>
      )}

      <nav className="abs-welcome__shortcuts" aria-label="Shortcuts">
        {shortcuts.map((s) =>
          s.external ? (
            <a key={s.label} className="abs-card" href={s.href} target="_blank" rel="noopener noreferrer">
              <span className="abs-card__label">{s.label} ↗</span>
              <span className="abs-card__hint">{s.hint}</span>
            </a>
          ) : (
            <Link key={s.label} className="abs-card" href={s.href}>
              <span className="abs-card__label">{s.label}</span>
              <span className="abs-card__hint">{s.hint}</span>
            </Link>
          ),
        )}
      </nav>

      <p className="abs-welcome__tip">
        Editing a page: the preview beside it updates as you type, and visitors see the changes only after you press{' '}
        <strong>Publish</strong>. To publish at a set time, use the arrow next to Publish and choose <strong>Schedule</strong>.
      </p>
    </section>
  )
}
