import crypto from 'node:crypto'
import type { Endpoint, PayloadRequest } from 'payload'
import { loadSiteData } from '../lib/site-data'
import { priceCart } from '../lib/pricing'

/* Public endpoints the website posts to (the only write access visitors have):
     POST /api/bookings/submit   booking from the cart page
     POST /api/bookings/message  message from the contact page
   Everything is validated again here and prices are recalculated from the database; nothing the
   browser sends about prices is trusted. Spam: a hidden "website" field (bots fill it in) and a
   per-connection rate limit. */

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const hits = new Map<string, number[]>()
function limited(key: string, max: number, windowMs: number): boolean {
  const now = Date.now()
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k)
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs)
  const over = recent.length >= max
  if (!over) recent.push(now)
  hits.set(key, recent)
  return over
}

/** Anonymised sender id (keyed hash of the visitor's IP), used only for rate limiting and spam review. */
const senderId = (req: PayloadRequest) =>
  crypto
    .createHmac('sha256', process.env.PAYLOAD_SECRET || '')
    .update(req.headers.get('cf-connecting-ip') || 'this-computer')
    .digest('hex')
    .slice(0, 16)

const fail = (error: string, status = 400) => Response.json({ error }, { status })
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

async function readJson(req: PayloadRequest): Promise<Record<string, unknown> | null> {
  try {
    const b = await req.json?.()
    return b && typeof b === 'object' && !Array.isArray(b) ? b : null
  } catch {
    return null
  }
}

const istToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
const addDays = (isoDate: string, n: number) => new Date(Date.parse(isoDate + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10)
const fmtTime = (hm: string) => {
  const [h, m] = hm.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`
}
const whenText = (date: string, time: string) => {
  const d = new Date(date + 'T00:00:00Z')
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${fmtTime(time)}`
}

async function newRef(req: PayloadRequest, prefix: string): Promise<string> {
  for (let i = 0; i < 5; i++) {
    const ref = `${prefix}-${i === 0 ? String(Date.now()).slice(-6) : crypto.randomInt(100000, 999999)}`
    const { totalDocs } = await req.payload.count({ collection: 'bookings', where: { ref: { equals: ref } }, overrideAccess: true, req })
    if (!totalDocs) return ref
  }
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`
}

export const submitBooking: Endpoint = {
  path: '/submit',
  method: 'post',
  handler: async (req) => {
    const sender = senderId(req)
    if (limited(`booking:${sender}`, 6, 10 * 60 * 1000)) {
      return fail('Too many bookings from this connection. Please send your booking to us on WhatsApp.', 429)
    }
    const b = await readJson(req)
    if (!b) return fail('Something went wrong. Please try again.')
    if (b.website) return Response.json({ ref: 'AB-' + String(Date.now()).slice(-6) }) // spam trap: pretend it worked

    const site = await loadSiteData(req.payload)
    const S = site.settings
    const byId = new Map(site.menu.lines.map((l) => [l.id, l]))
    const ids = Array.isArray(b.lines) ? [...new Set(b.lines.filter((x): x is string => typeof x === 'string'))].slice(0, 40) : []
    const lines = ids.map((id) => byId.get(id)).filter((l): l is NonNullable<typeof l> => Boolean(l))
    if (!lines.length) return fail('Your cart is empty. Please add the services again.')
    if (lines.length !== ids.length) return fail('Some services in your cart have changed. Please refresh the page and check your cart.')

    const where = b.where === 'home' ? 'home' : b.where === 'studio' ? 'studio' : null
    if (!where) return fail('Choose the studio or your home.')
    const date = text(b.date, 10)
    const today = istToday()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < addDays(today, -1) || date > addDays(today, S.bookingDays + 1)) return fail('Choose a date.')
    const time = text(b.time, 5)
    if (!S.slots.includes(time)) return fail('Choose a start time.')
    const name = text(b.name, 80)
    if (!name) return fail('Add your name.')
    const phone = String(b.phone ?? '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '')
    if (!/^[6-9]\d{9}$/.test(phone)) return fail('Enter a valid 10-digit mobile number.')
    const address = where === 'home' ? text(b.address, 500) : ''
    if (where === 'home' && address.length < 10) return fail('Add your full home address.')
    const notes = text(b.notes, 1000)
    const payment = b.payment === 'later' ? 'later' : 'online'
    const firstVisit = b.firstVisit === true

    const p = priceCart(lines, site.offers, {
      where,
      firstVisit,
      now: Date.now(),
      homeVisitFee: S.homeVisitFee,
      homeVisitFreeAbove: S.homeVisitFreeAbove,
    })
    const { totalDocs: before } = await req.payload.count({
      collection: 'bookings',
      where: { and: [{ phone: { equals: phone } }, { type: { equals: 'booking' } }, { status: { not_equals: 'spam' } }] },
      overrideAccess: true,
      req,
    })
    const ref = await newRef(req, 'AB')
    const when = whenText(date, time)

    await req.payload.create({
      collection: 'bookings',
      overrideAccess: true,
      req,
      data: {
        ref,
        type: 'booking',
        status: 'new',
        name,
        phone,
        when,
        date,
        time,
        where,
        payment,
        address,
        items: p.lines.map((l) => ({ line: l.line.id, name: l.line.name, price: l.line.price, discount: l.discount, from: l.line.from })),
        subtotal: p.subtotal,
        discount: p.discount,
        fee: p.fee,
        total: p.total,
        hasFrom: p.hasFrom,
        offers: p.applied.map((a) => `${a.title}: −₹${a.amount}`).join('\n'),
        notes,
        firstVisit,
        bookedBefore: before > 0,
        clientId: sender,
      } as any,
    })
    req.payload.logger.info(`New booking ${ref} (${lines.length} services, ₹${p.total})`)

    return Response.json({
      ref,
      summary: {
        lines: p.lines.map((l) => ({ name: l.line.name, price: l.line.price, final: l.final, from: l.line.from, offer: l.offer })),
        subtotal: p.subtotal,
        discount: p.discount,
        fee: p.fee,
        total: p.total,
        hasFrom: p.hasFrom,
        applied: p.applied.map((a) => ({ title: a.title, amount: a.amount })),
      },
    })
  },
}

export const submitMessage: Endpoint = {
  path: '/message',
  method: 'post',
  handler: async (req) => {
    const sender = senderId(req)
    if (limited(`message:${sender}`, 5, 10 * 60 * 1000)) return fail('Too many messages from this connection. Please message us on WhatsApp.', 429)
    const b = await readJson(req)
    if (!b) return fail('Something went wrong. Please try again.')
    if (b.website) return Response.json({ ok: true })
    const name = text(b.name, 80)
    const message = text(b.message, 2000)
    if (!name || !message) return fail('Add your name and a message.')
    const phone = String(b.phone ?? '').replace(/\D/g, '').slice(-10)
    await req.payload.create({
      collection: 'bookings',
      overrideAccess: true,
      req,
      data: { ref: await newRef(req, 'MSG'), type: 'message', status: 'new', name, phone, message, clientId: sender } as any,
    })
    return Response.json({ ok: true })
  },
}
