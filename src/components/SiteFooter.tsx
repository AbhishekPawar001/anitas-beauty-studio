import React from 'react'
import type { Settings } from '@/lib/content'
import { safeHref } from '@/lib/format'

export function SiteFooter({ s }: { s: Settings }) {
  return (
    <footer id="site-footer" className="site-footer">
      <div className="wrap foot-grid">
        <div className="foot-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="foot-logo" src="/assets/brand/logo-horizontal-dark.svg" alt={s.studioName} width={173} height={52} />
          {s.footerBlurb && <p>{s.footerBlurb}</p>}
        </div>
        <div>
          <h5>Book</h5>
          <ul>
            {s.footerLinks.map((l) => (
              <li key={l.link + l.label}>
                <a href={safeHref(l.link) ?? '#'}>{l.label}</a>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h5>Visit</h5>
          <ul>
            <li>{s.address}</li>
            <li>{s.phoneDisplay}</li>
            <li>
              <a href="/contact">Contact &amp; FAQ</a>
            </li>
          </ul>
        </div>
        <div>
          <h5>Open</h5>
          <ul className="tnum">
            {s.footerHours.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        </div>
      </div>
      <div className="wrap copy">
        <span>
          © {new Date().getFullYear()} {s.studioName}
        </span>
        <span>
          {s.socialLinks.map((x, i) => {
            const link = x.link ? safeHref(x.link) : null
            return (
              <React.Fragment key={x.label}>
                {i > 0 && ' · '}
                {link ? (
                  <a href={link} target="_blank" rel="noopener">
                    {x.label}
                  </a>
                ) : (
                  x.label
                )}
              </React.Fragment>
            )
          })}
        </span>
      </div>
    </footer>
  )
}
