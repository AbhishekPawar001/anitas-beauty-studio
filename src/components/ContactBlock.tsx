'use client'
import React, { useState } from 'react'

/** Contact page: studio details and a message form that opens WhatsApp (and also saves the message
    to the admin inbox). */
export function ContactBlock({
  detailsTitle,
  formTitle,
  formHint,
  address,
  phoneDisplay,
  hours,
  homeVisits,
  mapsLink,
  whatsapp,
  style,
}: {
  detailsTitle: string
  formTitle: string
  formHint: string
  address: string
  phoneDisplay: string
  hours: string
  homeVisits: string
  mapsLink: string
  whatsapp: string
  style?: React.CSSProperties
}) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [text, setText] = useState('')
  const [website, setWebsite] = useState('') // spam trap, hidden from people
  const [err, setErr] = useState('')
  const [url, setUrl] = useState('')

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !text.trim()) {
      setErr('Add your name and a message.')
      setUrl('')
      return
    }
    setErr('')
    setUrl('https://wa.me/' + whatsapp + '?text=' + encodeURIComponent(`Hi Anita's, this is ${name.trim()}.\n${text.trim()}`))
    // Keep a copy in the admin inbox. WhatsApp works even if this fails.
    fetch('/api/bookings/message', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name.trim(), phone: phone.trim(), message: text.trim(), website }),
      keepalive: true,
    }).catch(() => {})
  }

  return (
    <section className="section" style={style}>
      <div className="wrap contact-grid">
        <div className="panel">
          <h3>{detailsTitle}</h3>
          <div className="contact-lines" id="lines">
            <div>
              <span>Address</span>
              {address}
            </div>
            <div>
              <span>Phone &amp; WhatsApp</span>
              {phoneDisplay}
            </div>
            <div>
              <span>Hours</span>
              {hours}
            </div>
            {homeVisits && (
              <div>
                <span>Home visits</span>
                {homeVisits}
              </div>
            )}
          </div>
          {mapsLink && (
            <a className="btn btn-ghost" style={{ justifySelf: 'start' }} href={mapsLink} target="_blank" rel="noopener">
              Open in Google Maps
            </a>
          )}
        </div>
        <form className="panel" id="msg-form" noValidate onSubmit={submit}>
          <h3>{formTitle}</h3>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="c-name">Name</label>
              <input id="c-name" autoComplete="name" placeholder="Priya Sharma" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="c-phone">Mobile number</label>
              <input id="c-phone" type="tel" inputMode="tel" placeholder="98765 43210" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="field full">
              <label htmlFor="c-text">Message</label>
              <textarea id="c-text" placeholder={formHint} value={text} onChange={(e) => setText(e.target.value)} />
            </div>
            <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, overflow: 'hidden' }}>
              <label htmlFor="c-website">Website</label>
              <input id="c-website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </div>
          </div>
          <p className="form-error" id="c-err" hidden={!err}>
            {err}
          </p>
          <button className="btn btn-primary" type="submit">
            Continue on WhatsApp
          </button>
          <p id="c-ok" hidden={!url}>
            Your message is ready.{' '}
            <a className="link-btn" href={url} target="_blank" rel="noopener">
              Send it on WhatsApp
            </a>
          </p>
        </form>
      </div>
    </section>
  )
}
